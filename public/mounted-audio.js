// Only retry reads that can succeed against the same file version.
class InvalidSource extends Error {}

async function request(url, options, timeout, parent, consume) {
  parent?.throwIfAborted()
  const controller = new AbortController()
  const stop = () => controller.abort()
  parent?.addEventListener('abort', stop, { once: true })
  let timer
  function progress() {
    clearTimeout(timer)
    timer = setTimeout(stop, timeout)
  }
  try {
    progress()
    const response = await fetch(url, { cache: 'no-store', redirect: 'error', ...options, signal: controller.signal })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status >= 500 || [408, 429].includes(response.status)) throw new Error('Share unavailable')
      throw new InvalidSource('Track unavailable')
    }
    return await consume(response, progress)
  } finally {
    clearTimeout(timer)
    parent?.removeEventListener('abort', stop)
  }
}

async function retry(operation, signal, retrying, timeouts) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation(timeouts[attempt])
    } catch (error) {
      signal?.throwIfAborted()
      if (error instanceof InvalidSource || attempt + 1 >= timeouts.length) throw error
      retrying?.()
    }
  }
}

function version(response) {
  return response.headers.get('ETag') || response.headers.get('Last-Modified')
}

// The Mac launcher exposes only the selected folder on the same loopback origin.
export async function localAudio(path, origin, { signal, retrying, timeouts = [7000, 30000] } = {}) {
  const url = new URL(path, origin)
  if (url.origin !== origin || url.hostname !== '127.0.0.1' || url.search || url.hash ||
      !/^\/local\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(url.pathname)) {
    throw new InvalidSource('Invalid local stream')
  }
  const response = await retry(timeout => request(url, { method: 'HEAD' }, timeout, signal, r => r),
    signal, retrying, timeouts)
  const size = Number(response.headers.get('Content-Length'))
  const type = response.headers.get('Content-Type')
  if (!Number.isSafeInteger(size) || size <= 0 || !type?.startsWith('audio/')) {
    throw new InvalidSource('Local audio unavailable')
  }
  const revision = version(response)

  // Stream one contiguous request into independent blocks. A retry starts at the
  // first unfinished block, so a slow network never delays a block already received.
  async function readRange(start, end, blockSize, abort, deliver) {
    let offset = start
    await retry(timeout => {
      const range = offset + '-' + (end - 1)
      return request(url, { headers: { Range: 'bytes=' + range } }, timeout, abort, async (part, progress) => {
        if (part.status !== 206 || part.headers.get('Content-Range') !== 'bytes ' + range + '/' + size ||
            version(part) !== revision) {
          await part.body?.cancel()
          throw new InvalidSource('Local file changed during playback')
        }
        const reader = part.body?.getReader()
        if (!reader) throw new Error('Empty range')
        try {
          let block = new Uint8Array(Math.min(blockSize, end - offset))
          let used = 0
          while (offset < end) {
            const { value, done } = await reader.read()
            if (done) throw new Error('Incomplete audio read')
            progress()
            if (value.byteLength > end - offset - used) throw new InvalidSource('Invalid audio range')
            for (let i = 0; i < value.byteLength;) {
              const n = Math.min(block.length - used, value.byteLength - i)
              block.set(value.subarray(i, i + n), used)
              i += n
              used += n
              if (used === block.length) {
                abort?.throwIfAborted()
                deliver(offset, block)
                offset += used
                used = 0
                if (offset < end) block = new Uint8Array(Math.min(blockSize, end - offset))
              }
            }
          }
        } finally {
          void reader.cancel().catch(() => {})
          reader.releaseLock()
        }
      })
    }, abort, retrying, timeouts)
  }

  return {
    size, type, version: revision, readRange,
    slice(start, end) {
      return {
        async arrayBuffer() {
          let buffer
          await readRange(start, end, end - start, signal, (_, data) => { buffer = data.buffer })
          return buffer
        }
      }
    }
  }
}
