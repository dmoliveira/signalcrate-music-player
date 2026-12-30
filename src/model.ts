import { bookmarks, type Station } from './online.ts'
import { spaces, type Space } from './acoustics.ts'
import { colors, type Tone } from './sound.ts'

export const skins = ['Graphite', 'Silver', 'Ultraviolet', 'Amber', 'Lagoon', 'Arcade', 'Cobalt', 'Dusk', 'Mono'] as const
export type Skin = typeof skins[number]
export const finishes = ['Classic', 'Glass', 'Titanium', 'Walnut', 'Ceramic'] as const
export type Finish = typeof finishes[number]
export const visuals = ['Spectrum', 'Ribbon', 'Prism', 'Aurora', 'Tape', 'Cascade'] as const
export type Visual = typeof visuals[number]
export const nextVisual = (current: Visual) => visuals[(visuals.indexOf(current) + 1) % visuals.length]
export type Motion = 'system' | 'always' | 'off'
export const bands = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
export const presets = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Warm: [3, 3, 2, 1, 0, 0, 0, -1, -1, -2],
  'Vocal clarity': [-2, -2, -1, 0, 1, 2, 3, 2, 1, 0],
  'Bass boost': [5, 4, 3, 1, 0, 0, 0, 0, 0, 0],
  'Treble lift': [-1, -1, 0, 0, 0, 1, 1, 2, 3, 3],
  'Deep cut': [-5, -4, -2, -1, 0, 0, 0, 0, 0, 0],
  'Loudness': [4, 3, 2, 0, -1, -1, 0, 1, 2, 3],
  'Late night': [-4, -3, -2, 0, 1, 2, 2, 0, -1, -2]
}
export type DriveFolder = { id: string; folder: string }
export type Track = {
  driveFile?: string
  id: string
  title: string
  path: string
  source: string
  folder?: string
  duration?: number
  artist?: string
  album?: string
}
export type Playlist = { id: string; name: string; tracks: string[] }
export type Profile = {
  id: string
  name: string
  skin: Skin
  finish: Finish
  illustrated: boolean
  remainingTime: boolean
  stations: Station[]
  taps: boolean
  ambience: boolean
  space: Space
  mix: number
  volume: number
  muted: boolean
  cacheMiB: number
  networkBlocks: 1 | 4 | 8
  clearOnChange: boolean
  repeat: 'Off' | 'All' | 'One'
  shuffle: boolean
  eq: boolean
  preset: string
  gains: number[]
  preamp: number
  savedEQ: { name: string; gains: number[]; preamp: number }[]
  tone: Tone
  amount: number
  folderLists: { folder: string; list: string }[]
  showEq: boolean
  showQueue: boolean
  visual: Visual
  roomMode: 'Vinyl' | Visual
  tracks: Track[]
  lists: Playlist[]
  list: string
  current?: string
  position: number
  folders: string[]
  driveFolders?: DriveFolder[]
  includeSubfolders: boolean
  animations: Motion
  themedCursor: boolean
  compact: boolean
  rate: number
  favorites: string[]
  requests: string[]
  remaining: string[]
  history: string[]
  playingList?: string
  playingFolder?: string
  playingMatches?: string[]
  playingMix?: string
}
export const cacheSizes = [0, 1, 2, 4, 8, 16, 32, 64, 128]

export const speeds = [0.75, 1, 1.25, 1.5, 1.75, 2]

export function restoreProfile(profile: Profile): Profile {
  // Previous releases stored the animation preference as a checkbox.
  const motion: unknown = profile.animations
  const legacyRibbon = 'ribbon' in profile && profile.ribbon === true
  const ids = new Set(profile.tracks.map(item => item.id))
  const active = profile.lists.find(list => list.id === profile.list) || profile.lists[0]
  const current = profile.current && ids.has(profile.current) ? profile.current : undefined
  const keep = (items?: string[]) => Array.isArray(items) ? items.filter(id => ids.has(id)) : []
  const requests = [...new Set(keep(profile.requests))]
  const queued = new Set(requests)
  const remaining = profile.remaining ?? (current ? active.tracks.slice(active.tracks.indexOf(current) + 1) : [])
  // Older versions added a folder to the playlist selected during the initial import.
  const byId = new Map(profile.tracks.map(track => [track.id, track.folder]))
  const folderLists = profile.folderLists ?? profile.folders.flatMap(folder => {
    const list = profile.lists.find(item => item.tracks.some(id => byId.get(id) === folder))
    return list ? [{ folder, list: list.id }] : []
  })
  return {
    ...profile,
    folderLists,
    visual: visuals.includes(profile.visual) ? profile.visual : legacyRibbon ? 'Ribbon' : 'Spectrum',
    roomMode: profile.roomMode !== 'Vinyl' && visuals.includes(profile.roomMode) ? profile.roomMode : 'Vinyl',
    finish: finishes.includes(profile.finish) ? profile.finish : 'Classic',
    illustrated: profile.illustrated !== false,
    remainingTime: profile.remainingTime === true,
    stations: bookmarks(profile.stations),
    taps: profile.taps === true,
    ambience: profile.ambience === true && Object.hasOwn(spaces, profile.space),
    space: Object.hasOwn(spaces, profile.space) ? profile.space : 'Studio',
    mix: Number.isFinite(profile.mix) ? Math.max(0, Math.min(100, profile.mix)) : 35,
    playingMix: Array.isArray(profile.playingMatches) && typeof profile.playingMix === 'string' ? profile.playingMix : undefined,
    playingMatches: Array.isArray(profile.playingMatches) ? [...new Set(keep(profile.playingMatches))] : undefined,
    skin: skins.includes(profile.skin) ? profile.skin : 'Graphite',
    savedEQ: Array.isArray(profile.savedEQ) ? profile.savedEQ : [],
    tone: Object.hasOwn(colors, profile.tone) ? profile.tone : 'Off',
    amount: Number.isFinite(profile.amount) ? Math.max(0, Math.min(profile.amount, 100)) : 75,
    cacheMiB: cacheSizes.includes(profile.cacheMiB) ? profile.cacheMiB : 8,
    networkBlocks: profile.networkBlocks === 1 || profile.networkBlocks === 8 ? profile.networkBlocks : 4,
    clearOnChange: profile.clearOnChange !== false,
    includeSubfolders: profile.includeSubfolders !== false,
    animations: motion === false || motion === 'off' ? 'off' : motion === 'always' ? 'always' : 'system',
    themedCursor: profile.themedCursor !== false,
    compact: profile.compact === true,
    rate: speeds.includes(profile.rate) ? profile.rate : 1,
    list: active.id, current, position: current && Number.isFinite(profile.position) ? Math.max(0, profile.position) : 0,
    favorites: [...new Set(keep(profile.favorites))], requests,
    remaining: [...new Set(keep(remaining))].filter(id => !queued.has(id)),
    history: keep(profile.history).slice(-100), playingList: profile.playingList || active.id
  }
}
export function newProfile(name: string): Profile {
  const list = crypto.randomUUID()
  return {
    id: crypto.randomUUID(), name, skin: 'Graphite', volume: 0.7, muted: false,
    illustrated: true, remainingTime: false, stations: [],
    finish: 'Glass', taps: false, ambience: false, space: 'Studio', mix: 35,
    cacheMiB: 8, networkBlocks: 4, clearOnChange: true, includeSubfolders: true,
    animations: 'system', themedCursor: true, compact: false, rate: 1,
    favorites: [], requests: [], remaining: [], history: [],
    repeat: 'Off', shuffle: false, eq: true, preset: 'Flat', gains: [...presets.Flat],
    savedEQ: [], tone: 'Off', amount: 75, folderLists: [],
    preamp: 0, showEq: true, showQueue: true, visual: 'Prism', roomMode: 'Vinyl', tracks: [],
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
export function trackFolder(track: Track) {
  return track.folder ? track.path.slice(0, track.path.lastIndexOf('/')) : ''
}

export function mergeTracks(profile: Profile, incoming: Track[], folder?: string, recursive = true, partial = false, initialList: string | null = profile.list) {
  const all = new Map(profile.tracks.map(track => [track.id, track]))
  const found = new Set(incoming.map(track => track.id))
  const removed = new Set<string>()
  if (folder && !partial) {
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
    const existing = all.get(track.id)
    if (existing) {
      // Drive identities survive file moves and renames. Preserve tags already read.
      if (track.driveFile && track.path !== existing.path) {
        all.set(track.id, { ...existing, path: track.path, title: existing.artist || existing.album ? existing.title : track.title })
      }
      continue
    }
    added.push(track.id)
    all.set(track.id, track)
  }
  const linked = folder && profile.folders.includes(folder)
  const target = linked ? profile.folderLists.find(item => item.folder === folder)?.list : initialList
  const folderLists = folder && !linked && initialList
    ? [...profile.folderLists, { folder, list: initialList }] : profile.folderLists
  const lists = profile.lists.map(list => {
    const ids = list.tracks.filter(id => !removed.has(id))
    if (list.id === target) {
      const present = new Set(ids)
      const candidates = linked ? added : [...found]
      ids.push(...candidates.filter(id => !present.has(id)))
    }
    return { ...list, tracks: ids }
  })
  const folders = folder && !profile.folders.includes(folder) ? [...profile.folders, folder] : profile.folders
  const keep = (ids: string[]) => ids.filter(id => !removed.has(id))
  const current = profile.current && !removed.has(profile.current) ? profile.current : undefined
  const remaining = keep(profile.remaining)
  if (current && !profile.playingMatches && (profile.playingList === target || profile.playingList === 'library')) {
    for (const id of added) {
      if (!profile.playingFolder || trackFolder(all.get(id)!) === profile.playingFolder) remaining.push(id)
    }
  }
  return {
    ...profile, folderLists, tracks: [...all.values()], lists, folders, current, position: current ? profile.position : 0,
    playingMatches: current && profile.playingMatches ? keep(profile.playingMatches) : undefined,
    playingMix: current ? profile.playingMix : undefined,
    playingFolder: current ? profile.playingFolder : undefined,
    favorites: keep(profile.favorites), history: keep(profile.history), requests: keep(profile.requests), remaining
  }
}
export function moveTrack(ids: string[], from: number, to: number) {
  if (from === to || from < 0 || from >= ids.length || to < 0 || to >= ids.length) return ids
  const next = [...ids]
  next.splice(to, 0, next.splice(from, 1)[0])
  return next
}
