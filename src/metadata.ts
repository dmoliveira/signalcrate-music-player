import type { Track } from './model'

const limit = 2 * 1024 * 1024

async function readPrefix(source: File | string, signal: AbortSignal) {
  if (typeof source !== 'string') {
    return new Uint8Array(await source.slice(0, limit).arrayBuffer())
  }
  const response = await fetch(source, { headers: { Range: 'bytes=0-' + (limit - 1) }, signal })
  // A range-ignorant server could return the entire recording. Never consume it.
  if (response.status !== 206 || Number(response.headers.get('Content-Length')) > limit) {
    await response.body?.cancel()
    return null
  }
  return new Uint8Array(await response.arrayBuffer())
}

export async function readTags(source: File | string, track: Track, signal: AbortSignal) {
  const prefix = await readPrefix(source, signal)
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
