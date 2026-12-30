import { rainwave, rainwaveLink, rainwavePage } from './rainwave.ts'

// Online sources are separate from file handles, playlist IDs and launcher URLs.
// Only an explicit Play, Preview or Open action may contact a host.
export type OnlineKind = 'radio' | 'audio' | 'site'
export type Station = { kind: OnlineKind; url: string; name: string }
export const stationLimit = 200
export const listLimit = 256 * 1024

// Website links stay available separately from the in-player radio shortcut.
export const webGuides = [
  { title: 'Rainwave', label: 'Channel website', url: rainwavePage, slot: 5 },
  { title: 'OC ReMix', label: 'Music library', url: 'https://ocremix.org/', slot: 7 }
]

export type OnlineDraft = {
  link?: Station
  preview?: ReturnType<typeof stationList>
  problem?: string
}

// Link drops open an editable draft. They never start playback or a lookup.
export function droppedLink(data: string) {
  const line = data.split(/\r\n?|\n/).map(row => row.trim()).find(row => row && !row.startsWith('#'))
  const url = line && onlineAddress(line)
  if (!url) return
  if (rainwaveLink(url)) return { ...rainwave }
  const kind = website(url) ? 'site' : /\.(mp3|wav|flac|m4a|ogg|opus|aac|webm)$/i.test(url.pathname) ? 'audio' : 'radio'
  return makeStation(kind, url.href)
}

export function stationDraft(text: string, bytes: number): OnlineDraft {
  if (bytes > listLimit) return { problem: 'Choose a station list up to 256 KiB.' }
  try {
    return { preview: stationList(text) }
  } catch (error) {
    return { problem: error instanceof Error ? error.message : 'Could not read the station list.' }
  }
}

export function onlineAddress(input: string) {
  const value = input.trim()
  if (!/^https?:\/\/[^/\\\s]/i.test(value) || /[\u0000-\u001f\u007f\\]/.test(value) || value.length > 4096) return
  try {
    const url = new URL(value)
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) return
    if (url.username || url.password || url.href.length > 4096) return
    // Never turn the Mac launcher's session-specific routes into bookmarks.
    if (loopback && url.port === '4187') return
    return url
  } catch { return }
}

export function makeStation(kind: OnlineKind, input: string, title = ''): Station | undefined {
  const url = onlineAddress(input)
  if (!url || !['radio', 'audio', 'site'].includes(kind)) return
  const preset = kind === 'radio' && rainwaveLink(url) ? rainwave : undefined
  const name = title.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 90) || preset?.name || url.hostname.replace(/^www\./, '')
  return { kind, name, url: preset?.url ?? url.href }
}

export function canBookmark(item: Station) {
  // Query strings and fragments can carry signed or private playback details.
  return !/[?#]/.test(item.url) && !!onlineAddress(item.url)
}

export function bookmarks(input: unknown): Station[] {
  const seen = new Set<string>()
  const items: Station[] = []
  if (Array.isArray(input)) for (const value of input) {
    if (items.length === stationLimit) break
    if (typeof value?.name !== 'string' || typeof value.url !== 'string') continue
    const item = makeStation(value.kind, value.url, value.name)
    if (!item || !canBookmark(item) || seen.has(item.url)) continue
    seen.add(item.url)
    items.push(item)
  }
  return items
}

export function website(url: URL) {
  if (/\.(?:mp3|ogg|oga|opus|aac|aacp|wav|flac|m4a|webm|m3u8?|pls)$/i.test(url.pathname)) return false
  return /(^|\.)(?:ocremix\.org|rainwave\.cc|soundcloud\.com|spotify\.com|bandcamp\.com|youtube\.com|youtu\.be|music\.apple\.com)$/.test(url.hostname) ||
    /\.html?$/i.test(url.pathname)
}

export function stationListURL(url: URL) {
  return /\.(?:pls|m3u)$/i.test(url.pathname)
}

// A preview retrieves a single text response on an explicit user gesture.
// Never use the local launcher as a proxy or contact entries while parsing.
export async function previewStationList(address: string, signal: AbortSignal) {
  const url = onlineAddress(address)
  if (!url || !stationListURL(url)) throw new Error('Use an HTTPS link ending in .m3u or .pls.')
  const response = await fetch(url, {
    mode: 'cors', cache: 'no-store', credentials: 'omit', redirect: 'error',
    referrerPolicy: 'no-referrer', signal
  })
  if (!response.body || !response.ok) {
    await response.body?.cancel()
    throw new Error('Could not open this list. Try a downloaded M3U or PLS file.')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0, data = ''
  try {
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? ''
    if (type && !/^(?:text\/(?:plain|uri-list)|application\/(?:octet-stream|(?:vnd\.apple\.|x-)?mpegurl|x-scpls)|audio\/(?:x-)?(?:scpls|mpegurl|m3u|pls))$/.test(type)) {
      throw new Error('This address did not return a text station list.')
    }
    if (Number(response.headers.get('content-length')) > listLimit) throw new Error('Choose a station list up to 256 KiB.')
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > listLimit) throw new Error('Choose a station list up to 256 KiB.')
      data += decoder.decode(value, { stream: true })
    }
    return stationList(data + decoder.decode())
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

// Parse text only. The preview never follows links,
// nested playlists, HLS segments, relative paths, or local filenames.
export function stationList(text: string) {
  if (text.length > listLimit) throw new Error('Choose a station list up to 256 KiB.')
  if (/^\s*#EXT-X-/im.test(text)) throw new Error('This is an HLS playlist. Paste its HTTPS address for native playback.')
  const lines = text.trim().split(/\r\n?|\n/).map(x => x.trim())
  const pls = lines.some(line => /^\[playlist\]$/i.test(line))
  const labels = new Map<string, string>()
  const lengths = new Map<string, number>()
  if (pls) for (const line of lines) {
    const match = line.match(/^title(\d+)\s*=(.*)$/i)
    if (match) labels.set(match[1], match[2])
    const length = line.match(/^length(\d+)\s*=(.*)$/i)
    if (length) lengths.set(length[1], Number(length[2]))
  }
  const stations: Station[] = []
  const seen = new Set<string>()
  let title = '', duration = 0, skipped = 0
  for (const line of lines) {
    if (!line) continue
    if (/^#EXTINF:/i.test(line)) {
      duration = parseFloat(line.slice(8))
      title = line.includes(',') ? line.slice(line.indexOf(',') + 1) : ''
      continue
    }
    if (/^[#;]/.test(line)) continue
    const row = line.match(/^file(\d+)\s*=(.*)$/i)
    if (pls && !row) continue
    const seconds = pls ? lengths.get(row![1]) : duration
    const kind = seconds && seconds > 0 ? 'audio' : 'radio'
    const item = makeStation(kind, pls ? row![2] : line, pls ? labels.get(row![1]) : title)
    title = ''
    duration = 0
    if (!item || seen.has(item.url) || stations.length >= stationLimit ||
      stationListURL(new URL(item.url))) { skipped++; continue }
    seen.add(item.url)
    if (website(new URL(item.url))) item.kind = 'site'
    stations.push(item)
  }
  if (!stations.length) throw new Error('No usable HTTPS links. Choose a radio M3U or PLS, or paste a direct address.')
  return { stations, skipped }
}

export function nextStation(items: Station[], current: Station, direction: number) {
  const channels = items.filter(item => item.kind !== 'site')
  const i = channels.findIndex(item => item.url === current.url)
  if (!channels.length || (channels.length === 1 && i === 0)) return
  if (i < 0) return direction > 0 ? channels[0] : channels.at(-1)
  return channels[(i + direction + channels.length) % channels.length]
}
