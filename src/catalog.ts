import { mergeTracks, trackFolder, type Playlist, type Profile, type Track } from './model.ts'
import { addToPlaylist } from './queue.ts'
import { matchTracks } from './search.ts'

export const trackCount = (count: number) => count.toLocaleString() + (count === 1 ? ' track' : ' tracks')
export const fileType = (track: Track) => track.path.match(/\.([a-z0-9]{1,6})$/i)?.[1].toUpperCase() || ''
export function trackContext(track: Track) {
  const tags = [track.artist, track.album].filter(Boolean).join(' · ')
  const folder = trackFolder(track)
  return tags || (folder.includes('/') ? folder.slice(folder.lastIndexOf('/') + 1) : track.source)
}

export type Filters = { directory: string; format: string; filename: string; query: string }
export const allTracks: Filters = { directory: '', format: '', filename: '', query: '' }

// Match the filename on disk even after reading ID3 tags changes the display title.
function stem(track: Track) {
  return track.path.slice(track.path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '').normalize('NFC').toLowerCase()
}

const order = new Intl.Collator(undefined, { numeric: true })
export function catalog(tracks: Track[], filter: Filters) {
  const { directory, filename, format, query } = filter
  const prefix = directory ? directory + '/' : ''
  const children = new Map<string, number>()
  const formats = new Map<string, number>()
  const filenames = new Map<string, number>()
  const match = query.trim() ? matchTracks(query.trim()) : undefined
  const matches: Track[] = []
  let total = 0
  for (const track of tracks) {
    const path = trackFolder(track)
    if (directory && path !== directory && !path.startsWith(prefix)) continue
    total++
    if (path !== directory) {
      const child = path.slice(prefix.length).split('/', 1)[0]
      children.set(child, (children.get(child) || 0) + 1)
    }
    const type = fileType(track)
    if (type) formats.set(type, (formats.get(type) || 0) + 1)
    const key = stem(track)
    if (key) filenames.set(key, (filenames.get(key) || 0) + 1)
    if (format && type !== format || filename && key !== filename) continue
    if (!match || Number.isFinite(match(track))) matches.push(track)
  }
  return {
    total, matches, formats: [...formats].sort(([a], [b]) => order.compare(a, b)),
    children: [...children].sort(([a], [b]) => order.compare(a, b)),
    // A recording project often has one master, source and preview in each take.
    filenames: [...filenames].filter(([, n]) => n > 1)
      .sort(([a, n], [b, m]) => m - n || order.compare(a, b)).slice(0, 20)
  }
}

export function nameTaken(lists: Playlist[], name: string, except?: string) {
  const normalized = (name: string) => name.trim().normalize('NFC').toLowerCase()
  return lists.some(item => item.id !== except && normalized(item.name) === normalized(name))
}

export function uniqueName(lists: Playlist[], suggestion: string) {
  const base = suggestion.trim().slice(0, 40) || 'New playlist'
  const known = new Set(lists.map(item => item.name.trim().normalize('NFC').toLowerCase()))
  let name = base
  for (let i = 2; known.has(name.normalize('NFC').toLowerCase()); i++) {
    const suffix = ' ' + i
    name = base.slice(0, 40 - suffix.length) + suffix
  }
  return name
}

// Opening a folder preview must never implicitly subscribe a curated playlist
// to every new file on the share. Preserve any existing source playlist link.
export function saveSelection(profile: Profile, ids: string[], name?: string, source?: { tracks: Track[]; folder: string; drive?: { id: string; folder: string } }) {
  const library = source ? mergeTracks(profile, source.tracks, source.folder, true, true, null) : profile
  const known = new Set(library.tracks.map(item => item.id))
  const tracks = [...new Set(ids.filter(id => known.has(id)))]
  if (!tracks.length) return profile
  const visible = { ...library, showQueue: true, compact: false }
  const drive = source?.drive
  if (drive && !library.driveFolders?.some(root => root.id === drive.id)) {
    visible.driveFolders = [...(library.driveFolders ?? []), drive]
  }
  if (!name) return addToPlaylist(visible, library.list, tracks)
  const list = crypto.randomUUID()
  return { ...visible, list, lists: [...library.lists, { id: list, name: uniqueName(library.lists, name), tracks }] }
}

// A fresh explicit launch may attach its initial folders. Reloading or switching
// profiles may only restore mounted sources already in that profile.
export function restoreSources(names: string[], known: string[], initial: number) {
  const linked = new Set(known)
  return names.filter((name, index) => index < initial || linked.has(name))
}

export function followFolder(profile: Profile, folder: string, list: string): Profile {
  if (!profile.folders.includes(folder) || (list && !profile.lists.some(item => item.id === list))) return profile
  const folderLists = profile.folderLists.filter(item => item.folder !== folder)
  if (list) folderLists.push({ folder, list })
  return { ...profile, folderLists }
}
