export { localAudio } from './mounted-audio.js'

// Only encoded audio chunks retained by SignalCrate count towards this limit.
// The media element and the operating system manage their own playback buffers.
export const blockSize = 128 * 1024
const maxBytes = 128 * 1024 * 1024

export class AudioCache {
  blocks = new Map()
  pending = new Map()
  jobs = new Set()
  bytes = 0
  epoch = 0
  hits = 0
  reads = 0
  retries = 0
  constructor(limit, changed = () => {}) {
    this.changed = changed
    this.resize(limit, 4)
  }
  resize(limit, batch = this.batch) {
    this.batch = [1, 4, 8].includes(batch) ? batch : 4
    this.limit = Number.isSafeInteger(limit) ? Math.max(0, Math.min(limit, maxBytes)) : 0
    if (!this.limit) this.epoch++
    this.trim()
    this.changed(this.bytes)
  }
  trim() {
    while (this.bytes > this.limit) this.drop(this.blocks.keys().next().value)
  }
  drop(key) {
    const item = this.blocks.get(key)
    if (item) this.bytes -= item.data.byteLength
    this.blocks.delete(key)
  }
  clear() {
    this.epoch++
    this.pending.clear()
    this.blocks.clear()
    this.bytes = 0
    this.changed(0)
  }
  removeWhere(test) {
    for (const [key, block] of this.blocks) {
      if (test(block)) this.drop(key)
    }
    this.changed(this.bytes)
  }
  summary(track) {
    const retained = new Map()
    let current = 0
    for (const item of this.blocks.values()) {
      if (item.track === track) current += item.data.byteLength
      else {
        const bytes = retained.get(item.track) || 0
        retained.delete(item.track)
        retained.set(item.track, bytes + item.data.byteLength)
      }
    }
    const transfer = [...this.jobs].find(job => job.track === track && job.transfer)?.transfer
    return {
      transfer, bytes: this.bytes, current, earlier: retained.size, recent: [...retained].slice(-4).reverse(),
      hits: this.hits, reads: this.reads, retries: this.retries, pending: this.jobs.size
    }
  }
  abortUnused() {
    for (const job of this.jobs) {
      if (![...job.users].some(valid => valid())) {
        job.controller.abort()
        this.release(job, new DOMException('Read cancelled', 'AbortError'))
      }
    }
  }
  release(job, error) {
    if (!this.jobs.delete(job)) return
    for (const slot of job.slots.values()) {
      if (this.pending.get(slot.key) === slot) this.pending.delete(slot.key)
      slot.done({ error })
    }
    this.changed(this.bytes)
  }
  async read(file, key, start, end, active, { id, track = id, until = end } = {}) {
    const cached = this.blocks.get(key)
    if (cached) {
      this.blocks.delete(key)
      this.blocks.set(key, cached)
      this.hits++
      this.changed(this.bytes)
      return cached.data
    }
    let slot = this.pending.get(key)
    if (slot) {
      slot.job.users.add(active)
      this.hits++
    } else {
      const job = {
        controller: new AbortController(), users: new Set([active]), slots: new Map(), epoch: this.epoch
      }
      // Reserve adjacent blocks before starting a single mounted-folder range.
      // A concurrent seek or tag read joins the matching block instead of fetching it again.
      const count = file.readRange && id ? Math.min(this.batch, Math.floor(this.limit / blockSize)) : 1
      let stop = end
      for (let i = 0; i < Math.max(1, count); i++) {
        const offset = start + i * blockSize
        const name = i ? id + ':' + offset : key
        if (i && (offset >= until || this.pending.has(name) || this.blocks.has(name))) break
        if (i) stop = Math.min(file.size, offset + blockSize)
        const part = { key: name, job }
        part.ready = new Promise(resolve => { part.done = resolve })
        job.slots.set(offset, part)
        this.pending.set(name, part)
      }
      slot = job.slots.get(start)
      this.reads++
      job.track = track
      job.transfer = { done: 0, total: stop - start, started: Date.now() }
      this.jobs.add(job)
      this.changed(this.bytes)
      void this.fill(job, file, start, stop, id, track)
    }
    const { data, error } = await slot.ready
    if (error) throw error
    return data
  }
  async fill(job, file, start, end, id, track) {
    const deliver = (offset, data) => {
      if (job.controller.signal.aborted) return
      const slot = job.slots.get(offset)
      if (!slot || data.byteLength !== Math.min(blockSize, end - offset)) throw new Error('Incomplete audio read')
      if (this.pending.get(slot.key) === slot) this.pending.delete(slot.key)
      job.slots.delete(offset)
      if (job.epoch === this.epoch && this.limit >= data.byteLength &&
          [...job.users].some(valid => valid()) && !this.blocks.has(slot.key)) {
        this.blocks.set(slot.key, { data, id, track })
        this.bytes += data.byteLength
        this.trim()
        this.changed(this.bytes)
      }
      slot.done({ data })
    }
    try {
      if (file.readRange) {
        await file.readRange(start, end, blockSize, job.controller.signal, deliver, bytes => {
          if (!this.jobs.has(job) || job.controller.signal.aborted) return
          job.transfer.done = bytes
          this.changed(this.bytes)
        })
      } else deliver(start, new Uint8Array(await file.slice(start, end).arrayBuffer()))
      this.release(job, new Error('Incomplete audio read'))
    } catch (error) {
      this.release(job, error)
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

export function streamResponse(request, file, cache, id, active, track = id) {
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
  const valid = () => !cancelled && !request.signal.aborted && active()
  function cancel() {
    cancelled = true
    cache.abortUnused()
  }
  const body = request.method === 'HEAD' ? null : new ReadableStream({
    async pull(controller) {
      if (!valid()) return controller.error(new Error('Playback ended'))
      if (offset >= range.end) return controller.close()
      const start = Math.floor(offset / blockSize) * blockSize
      const end = Math.min(start + blockSize, file.size)
      let bytes
      request.signal.addEventListener('abort', cancel, { once: true })
      try {
        bytes = await cache.read(file, id + ':' + start, start, end, valid, {
          id, track, until: range.end
        })
      } finally {
        request.signal.removeEventListener('abort', cancel)
      }
      if (!valid()) {
        if (!cancelled) controller.error(new Error('Playback ended'))
        return
      }
      const next = Math.min(end, range.end)
      controller.enqueue(bytes.slice(offset - start, next - start))
      offset = next
      if (offset === range.end) controller.close()
    },
    cancel
  })
  return new Response(body, { status: partial ? 206 : 200, headers })
}
