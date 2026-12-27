// Only encoded audio chunks retained by SignalCrate count towards this limit.
// The media element and the operating system manage their own playback buffers.
export const blockSize = 128 * 1024

export class AudioCache {
  blocks = new Map()
  pending = new Map()
  bytes = 0
  epoch = 0
  constructor(limit, changed = () => {}) {
    this.limit = limit
    this.changed = changed
  }
  resize(limit) {
    this.limit = limit
    while (this.bytes > limit) {
      const key = this.blocks.keys().next().value
      this.bytes -= this.blocks.get(key).byteLength
      this.blocks.delete(key)
    }
    this.changed(this.bytes)
  }
  clear() {
    this.epoch++
    this.pending.clear()
    this.blocks.clear()
    this.bytes = 0
    this.changed(0)
  }
  async read(file, key, start, end, active) {
    const cached = this.blocks.get(key)
    if (cached) {
      this.blocks.delete(key)
      this.blocks.set(key, cached)
      return cached
    }
    const epoch = this.epoch
    // The audio element and the tag reader can request the same block concurrently.
    let pending = this.pending.get(key)
    if (!pending) {
      pending = file.slice(start, end).arrayBuffer()
      this.pending.set(key, pending)
    }
    let data
    try {
      data = new Uint8Array(await pending)
    } finally {
      if (this.pending.get(key) === pending) this.pending.delete(key)
    }
    if (data.byteLength !== end - start) throw new Error('Incomplete audio read')
    if (this.epoch === epoch && active() && this.limit >= data.byteLength && !this.blocks.has(key)) {
      this.blocks.set(key, data)
      this.bytes += data.byteLength
      this.resize(this.limit)
    }
    return data
  }
}

// The Mac launcher exposes only the selected folder on the same loopback origin.
export async function localAudio(path, origin) {
  const url = new URL(path, origin)
  if (url.origin !== origin || url.hostname !== '127.0.0.1' || !/^\/local\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(url.pathname)) {
    throw new Error('Invalid local stream')
  }
  const response = await fetch(url, { method: 'HEAD', cache: 'no-store' })
  const size = Number(response.headers.get('Content-Length'))
  const type = response.headers.get('Content-Type')
  if (!response.ok || !Number.isSafeInteger(size) || size <= 0 || !type?.startsWith('audio/')) {
    throw new Error('Local audio unavailable')
  }
  const version = response.headers.get('Last-Modified')
  return {
    size, type, version,
    slice(start, end) {
      return {
        async arrayBuffer() {
          const block = await fetch(url, { headers: { Range: 'bytes=' + start + '-' + (end - 1) }, cache: 'no-store' })
          if (block.status !== 206 || block.headers.get('Content-Range') !== 'bytes ' + start + '-' + (end - 1) + '/' + size ||
              block.headers.get('Last-Modified') !== version) {
            await block.body?.cancel()
            throw new Error('Local file changed during playback')
          }
          return block.arrayBuffer()
        }
      }
    }
  }
}

export function byteRange(header, size) {
  if (!header) return { start: 0, end: size }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size, Number(match[2]) + 1) : size
  return start < end && Number.isSafeInteger(start) ? { start, end } : null
}

export function streamResponse(request, file, cache, id, active) {
  const range = byteRange(request.headers.get('range'), file.size)
  const headers = {
    'Cache-Control': 'no-store',
    'Accept-Ranges': 'bytes',
    'Content-Type': file.type || 'application/octet-stream'
  }
  if (!range) {
    headers['Content-Range'] = 'bytes */' + file.size
    return new Response(null, { status: 416, headers })
  }
  let offset = range.start
  headers['Content-Length'] = String(range.end - offset)
  const partial = request.headers.has('range')
  if (partial) headers['Content-Range'] = 'bytes ' + offset + '-' + (range.end - 1) + '/' + file.size
  let cancelled = false
  const valid = () => !cancelled && active()
  const body = request.method === 'HEAD' ? null : new ReadableStream({
    async pull(controller) {
      if (!valid()) return controller.error(new Error('Playback ended'))
      if (offset >= range.end) return controller.close()
      const start = Math.floor(offset / blockSize) * blockSize
      const end = Math.min(start + blockSize, file.size)
      const bytes = await cache.read(file, id + ':' + start, start, end, valid)
      if (!valid()) {
        if (!cancelled) controller.error(new Error('Playback ended'))
        return
      }
      const next = Math.min(end, range.end)
      controller.enqueue(bytes.slice(offset - start, next - start))
      offset = next
      if (offset === range.end) controller.close()
    },
    cancel() { cancelled = true }
  })
  return new Response(body, { status: partial ? 206 : 200, headers })
}
