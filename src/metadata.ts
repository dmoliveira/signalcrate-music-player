import type { Track } from './model'

const limit = 2 * 1024 * 1024

const probe = 16 * 1024

async function read(source: File | string, start: number, end: number, signal: AbortSignal) {
  signal.throwIfAborted()
  if (typeof source !== 'string') return new Uint8Array(await source.slice(start, end).arrayBuffer())
  const response = await fetch(source, { headers: { Range: 'bytes=' + start + '-' + (end - 1) }, signal })
  // A range-ignorant server could return the entire recording. Never consume it.
  const length = Number(response.headers.get('Content-Length'))
  if (response.status !== 206 || !Number.isSafeInteger(length) || length <= 0 || length > end - start ||
      !response.headers.get('Content-Range')?.startsWith('bytes ' + start + '-')) {
    await response.body?.cancel()
    return null
  }
  const data = new Uint8Array(await response.arrayBuffer())
  return data.byteLength === length ? data : null
}

// Read only the ID3v2 header and a few frames for MP3/AAC. For FLAC, the last
// metadata block gives us an exact upper bound even when it contains artwork.
function prefixSize(first: Uint8Array, path: string) {
  if (/\.(mp3|aac)$/i.test(path)) {
    if (String.fromCharCode(...first.subarray(0, 3)) !== 'ID3') return probe
    const digits = first.subarray(6, 10)
    if (digits.some(n => n >= 128)) return probe
    const size = digits.reduce((total, n) => total * 128 + n, 0)
    return Math.min(limit, 10 + size + 4096)
  }
  if (String.fromCharCode(...first.subarray(0, 4)) === 'fLaC') {
    for (let i = 4; i + 4 <= first.length;) {
      const next = i + 4 + first[i + 1] * 65536 + first[i + 2] * 256 + first[i + 3]
      if (first[i] & 128) return Math.min(limit, next)
      i = next
    }
  }
  return limit
}

export async function readPrefix(source: File | string, path: string, signal: AbortSignal) {
  if (!/\.(mp3|aac|flac)$/i.test(path)) return read(source, 0, limit, signal)
  const first = await read(source, 0, probe, signal)
  if (!first || first.length < probe) return first
  const size = prefixSize(first, path)
  if (size <= first.length) return first
  const rest = await read(source, first.length, size, signal)
  if (!rest) return first
  const data = new Uint8Array(first.length + rest.length)
  data.set(first)
  data.set(rest, first.length)
  return data
}

export async function readTags(source: File | string, track: Track, signal: AbortSignal) {
  const prefix = await readPrefix(source, track.path, signal)
  if (!prefix?.length || signal.aborted) return
  const { parseBuffer, getCover } = await import('music-metadata')
  const parsed = await parseBuffer(prefix, { path: track.path }, {
    duration: false, skipPostHeaders: true, signal, maxMemoryAllocation: 4 * limit, maxWarnings: 3
  })
  const clean = (value?: string) => value?.trim().slice(0, 200) || undefined
  const details = {
    title: clean(parsed.common.title) || track.title,
    artist: clean(parsed.common.artist),
    album: clean(parsed.common.album)
  }
  const picture = getCover(parsed)
  const cover = picture && picture.data.length <= limit && /^image\/(jpeg|png|webp)$/i.test(picture.format)
    ? new Blob([new Uint8Array(picture.data)], { type: picture.format })
    : undefined
  return { details, cover }
}
