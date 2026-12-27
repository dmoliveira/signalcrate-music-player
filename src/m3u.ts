import type { Playlist, Track } from './model.ts'

export const playlistLimit = 4 * 1024 * 1024

// Keep file references relative to the imported roots. Never serialize playback URLs or handles.
export function exportM3U(list: Playlist, index: ReadonlyMap<string, Track>) {
  const lines = ['#EXTM3U', '#PLAYLIST:' + list.name.replace(/[\r\n]/g, ' ')]
  for (const id of list.tracks) {
    const track = index.get(id)
    if (!track || /[\r\n\0]/.test(track.path)) throw new Error('Unrepresentable playlist path')
    const label = [track.artist, track.title].filter(Boolean).join(' - ').replace(/[\r\n]/g, ' ')
    lines.push('#EXTINF:' + (track.duration ? Math.round(track.duration) : -1) + ',' + label, './' + track.path)
  }
  return lines.join('\r\n') + '\r\n'
}

function parts(path: string) {
  return path.normalize('NFC').toLowerCase().split(/[/\\]+/).filter(part => part && part !== '.' && part !== '..')
}

function localPath(value: string) {
  if (/^[a-z]:[/\\]/i.test(value)) return value
  if (/^(file|smb):\/\//i.test(value)) {
    try { return decodeURIComponent(new URL(value).pathname) } catch { return '' }
  }
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? '' : value
}

// Resolve names against the library only. A longer shared path wins over a basename match.
// An ambiguous name never selects an arbitrary album.
export function importM3U(text: string, tracks: Track[]) {
  const byName = new Map<string, { path: string[]; id: string }[]>()
  for (const track of tracks) {
    const path = parts(track.path)
    const key = path.at(-1)
    if (!key) continue
    const rows = byName.get(key) || []
    rows.push({ path, id: track.id })
    byName.set(key, rows)
  }
  const found = new Set<string>()
  let name = ''
  let missing = 0
  let ambiguous = 0
  let duplicates = 0
  for (const raw of text.split(/\r\n?|\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('#')) {
      if (line.toUpperCase().startsWith('#PLAYLIST:')) name = line.slice(10).trim().slice(0, 40)
      continue
    }
    const path = parts(localPath(line))
    const matches = byName.get(path.at(-1) || '')
    if (!matches) { missing++; continue }
    let score = 0
    let match = ''
    for (const candidate of matches) {
      let length = 1
      while (length < path.length && length < candidate.path.length &&
        path.at(-1 - length) === candidate.path.at(-1 - length)) length++
      if (length > score) {
        score = length
        match = candidate.id
      } else if (length === score) match = ''
    }
    if (!match) ambiguous++
    else if (found.has(match)) duplicates++
    else found.add(match)
  }
  return { name, ids: [...found], missing, ambiguous, duplicates }
}
