export const skins = ['Graphite', 'Silver', 'Ultraviolet'] as const
export type Skin = typeof skins[number]
export const bands = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
export const presets = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Warm: [3, 3, 2, 1, 0, 0, 0, -1, -1, -2],
  'Vocal clarity': [-2, -2, -1, 0, 1, 2, 3, 2, 1, 0],
  'Bass boost': [5, 4, 3, 1, 0, 0, 0, 0, 0, 0],
  'Late night': [-4, -3, -2, 0, 1, 2, 2, 0, -1, -2]
}
export type Track = {
  id: string
  title: string
  path: string
  source: string
  folder?: string
  duration?: number
}
export type Playlist = { id: string; name: string; tracks: string[] }
export type Profile = {
  id: string
  name: string
  skin: Skin
  volume: number
  muted: boolean
  cacheMiB: number
  clearOnChange: boolean
  repeat: 'Off' | 'All' | 'One'
  shuffle: boolean
  eq: boolean
  preset: string
  gains: number[]
  preamp: number
  showEq: boolean
  showQueue: boolean
  ribbon: boolean
  tracks: Track[]
  lists: Playlist[]
  list: string
  current?: string
  position: number
  folders: string[]
  includeSubfolders: boolean
  animations: boolean
  themedCursor: boolean
}
export const cacheSizes = [0, 1, 2, 4, 8, 16, 32, 64]

export function restoreProfile(profile: Profile): Profile {
  return {
    ...profile,
    cacheMiB: cacheSizes.includes(profile.cacheMiB) ? profile.cacheMiB : 8,
    clearOnChange: profile.clearOnChange !== false,
    includeSubfolders: profile.includeSubfolders !== false,
    animations: profile.animations !== false,
    themedCursor: profile.themedCursor !== false
  }
}
export function newProfile(name: string): Profile {
  const list = crypto.randomUUID()
  return {
    id: crypto.randomUUID(), name, skin: 'Graphite', volume: 0.7, muted: false,
    cacheMiB: 8, clearOnChange: true, includeSubfolders: true,
    animations: true, themedCursor: true,
    repeat: 'Off', shuffle: false, eq: true, preset: 'Flat', gains: [...presets.Flat],
    preamp: 0, showEq: true, showQueue: true, ribbon: false, tracks: [],
    list, lists: [{ id: list, name: 'My playlist', tracks: [] }], position: 0, folders: []
  }
}
export function formatTime(value?: number) {
  if (value === undefined || !Number.isFinite(value)) return '–:––'
  const seconds = Math.max(0, Math.floor(value))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return (hours ? hours + ':' + String(minutes).padStart(2, '0') : minutes) +
    ':' + String(seconds % 60).padStart(2, '0')
}
export function mergeTracks(profile: Profile, incoming: Track[], folder?: string, recursive = true) {
  const all = new Map(profile.tracks.map(track => [track.id, track]))
  const found = new Set(incoming.map(track => track.id))
  const removed = new Set<string>()
  if (folder) {
    for (const track of profile.tracks) {
      // A shallow scan cannot establish that a nested file was removed.
      if (track.folder !== folder || (!recursive && track.path.split('/').length > 2)) continue
      if (!found.has(track.id)) {
        all.delete(track.id)
        removed.add(track.id)
      }
    }
  }
  const added: string[] = []
  for (const track of incoming) {
    if (!all.has(track.id)) added.push(track.id)
    all.set(track.id, { ...all.get(track.id), ...track })
  }
  const lists = profile.lists.map(list => {
    const ids = list.tracks.filter(id => !removed.has(id))
    if (list.id === profile.list) {
      const present = new Set(ids)
      const refreshing = folder && list.tracks.some(id => all.get(id)?.folder === folder)
      const candidates = refreshing ? added : [...found]
      ids.push(...candidates.filter(id => !present.has(id)))
    }
    return { ...list, tracks: ids }
  })
  const folders = folder && !profile.folders.includes(folder) ? [...profile.folders, folder] : profile.folders
  return { ...profile, tracks: [...all.values()], lists, folders }
}
export function moveTrack(ids: string[], from: number, to: number) {
  if (from === to || from < 0 || from >= ids.length || to < 0 || to >= ids.length) return ids
  const next = [...ids]
  next.splice(to, 0, next.splice(from, 1)[0])
  return next
}
