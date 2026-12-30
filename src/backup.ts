import { describe } from './files.ts'
import { bands, newProfile, presets, restoreProfile, type Profile, type Track } from './model.ts'

export const backupLimit = 24 * 1024 * 1024
const toggles = ['taps', 'ambience', 'muted', 'clearOnChange', 'shuffle', 'eq', 'showEq',
  'showQueue', 'includeSubfolders', 'themedCursor', 'compact'] as const
const choices = ['skin', 'finish', 'space', 'tone', 'visual', 'roomMode', 'animations', 'repeat',
  'cacheMiB', 'networkBlocks', 'rate'] as const

// File handles and the launcher's session addresses live outside Profile. Build a
// new record from an allowlist so future fields are private by default, too.
export function exportProfile(p: Profile, position = p.position) {
  const keys = new Map(p.tracks.map((track, i) => [track.id, i]))
  const lists = new Map(p.lists.map((list, i) => [list.id, i]))
  const refs = (ids: string[]) => ids.map(id => keys.get(id)).filter(n => n !== undefined)
  const settings = Object.fromEntries([...toggles, ...choices].map(k => [k, p[k]]))
  const data = {
    format: 'signalcrate-profile', version: 1, name: p.name,
    settings: {
      ...settings, illustrated: p.illustrated, remainingTime: p.remainingTime, volume: p.volume, mix: p.mix, amount: p.amount,
      gains: p.gains, preamp: p.preamp, preset: p.preset,
      savedEQ: p.savedEQ.map(({ name, preamp, gains }) => ({ name, preamp, gains }))
    },
    tracks: p.tracks.map(({ id, title, path, folder, artist, album, duration, driveFile }) => {
      const [, , size, modified] = folder ? [] : JSON.parse(id)
      return { title, path, folder, artist, album, duration, size, modified, driveFile }
    }),
    playlists: p.lists.map(list => ({ name: list.name, tracks: refs(list.tracks) })),
    folders: p.folders.map(name => {
      const driveId = p.driveFolders?.find(root => root.folder === name)?.id
      const target = p.folderLists.find(item => item.folder === name)
      return { name, playlist: target && lists.get(target.list), driveId }
    }),
    selected: lists.get(p.list), favorites: refs(p.favorites),
    playback: {
      current: p.current ? keys.get(p.current) : undefined, position,
      playlist: p.playingList === 'library' ? 'library' : lists.get(p.playingList || p.list),
      folder: p.playingFolder, matches: p.playingMatches && refs(p.playingMatches), mix: p.playingMix,
      history: refs(p.history), requests: refs(p.requests), remaining: refs(p.remaining)
    }
  }
  const json = JSON.stringify(data)
  if (new TextEncoder().encode(json).length > backupLimit) throw new Error('Backup exceeds 24 MiB')
  return json
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error('Invalid SignalCrate profile')
}
function record(value: unknown) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Record<string, unknown>
}
function array(value: unknown, max = 100_000): unknown[] {
  check(Array.isArray(value) && value.length <= max)
  return value
}
function text(value: unknown, max = 4096) {
  check(typeof value === 'string' && value.length <= max && !value.includes('\0'))
  return value
}
function name(value: unknown) {
  const label = text(value, 100).trim()
  check(label)
  return label
}
function number(value: unknown, min: number, max: number) {
  check(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max)
  return value
}
function pick<T>(items: readonly T[], key: unknown) {
  check(typeof key === 'number' && Number.isSafeInteger(key) && key >= 0 && key < items.length)
  return items[key]
}

function restoreSettings(p: Profile, value: unknown) {
  const settings = record(value)
  // Optional fields keep v1 backups from earlier players usable. Station
  // addresses stay on the device, outside the portable profile.
  for (const key of ['illustrated', 'remainingTime'] as const) {
    if (typeof settings[key] === 'boolean') p[key] = settings[key]
  }
  for (const key of toggles) {
    const state = settings[key]
    check(typeof state === 'boolean')
    p[key] = state
  }
  for (const key of choices) {
    // restoreProfile normalizes the known skin, DSP and device choices.
    check(typeof p[key] === typeof settings[key])
    Object.assign(p, { [key]: settings[key] })
  }
  check(['Off', 'All', 'One'].includes(p.repeat))
  p.volume = number(settings.volume, 0, 1)
  p.amount = number(settings.amount, 0, 100)
  p.mix = number(settings.mix, 0, 100)
  const gain = (v: unknown) => number(v, -12, 12)
  const bandsFor = (values: unknown) => {
    const gains = array(values, bands.length).map(gain)
    check(gains.length === bands.length)
    return gains
  }
  p.preamp = gain(settings.preamp)
  p.gains = bandsFor(settings.gains)
  p.preset = name(settings.preset)
  const names = new Set([...Object.keys(presets), 'Custom'].map(s => s.toLowerCase()))
  p.savedEQ = array(settings.savedEQ, 1000).map(item => {
    const eq = record(item)
    const title = name(eq.name)
    check(!names.has(title.toLowerCase()))
    names.add(title.toLowerCase())
    return { name: title, preamp: gain(eq.preamp), gains: bandsFor(eq.gains) }
  })
}

function driveId(value: unknown) {
  const id = text(value, 256)
  check(/^[a-zA-Z0-9_-]+$/.test(id))
  return id
}
function readTrack(item: unknown, roots: Map<string, string>): Track {
  const value = record(item)
  const path = text(value.path)
  const parts = path.split('/')
  check(!/^(?:[a-z]:|\\|[a-z]+:\/\/)/i.test(path) && parts.every(s => s && s !== '.' && s !== '..'))
  const folder = value.folder === undefined ? undefined : text(value.folder)
  check(folder ? parts.length > 1 && parts[0] === folder : parts.length === 1)
  const info = folder || value.size == null ? undefined : {
    size: number(value.size, 0, Number.MAX_SAFE_INTEGER),
    lastModified: number(value.modified, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
  }
  const track = describe(path, folder, info)
  const root = folder && roots.get(folder)
  if (root) {
    track.driveFile = driveId(value.driveFile)
    track.id = JSON.stringify(['drive', root, track.driveFile])
  } else check(value.driveFile === undefined)
  track.title = text(value.title)
  if (value.artist !== undefined) track.artist = text(value.artist)
  if (value.album !== undefined) track.album = text(value.album)
  if (value.duration !== undefined) track.duration = number(value.duration, 0, Number.MAX_SAFE_INTEGER)
  return track
}

// Recreate all local identities rather than trusting IDs or handles from a file.
export function importProfile(json: string) {
  check(json.length <= backupLimit)
  const data = record(JSON.parse(json))
  check(data.format === 'signalcrate-profile' && data.version === 1)
  const profile = newProfile(name(data.name))
  restoreSettings(profile, data.settings)
  const roots = new Map<string, string>()
  const folders = new Set<string>()
  for (const entry of array(data.folders, 10000)) {
    const item = record(entry)
    const folder = text(item.name)
    check(folder && folder !== '.' && folder !== '..' && !folder.includes('/') && !folders.has(folder))
    folders.add(folder)
    if (item.driveId !== undefined) roots.set(folder, driveId(item.driveId))
  }
  profile.folders = [...folders]
  if (roots.size) {
    check(new Set(roots.values()).size === roots.size)
    profile.driveFolders = [...roots].map(([folder, id]) => ({ folder, id }))
  }
  profile.tracks = array(data.tracks).map(item => readTrack(item, roots))
  check(new Set(profile.tracks.map(track => track.id)).size === profile.tracks.length)
  const trackId = (key: unknown) => pick(profile.tracks, key).id
  const refs = (items: unknown) => array(items).map(trackId)
  profile.lists = array(data.playlists, 10000).map(entry => {
    const list = record(entry)
    return { id: crypto.randomUUID(), name: name(list.name), tracks: refs(list.tracks) }
  })
  const listId = (key: unknown) => pick(profile.lists, key).id
  profile.list = listId(data.selected)
  for (const entry of array(data.folders, 10000)) {
    const item = record(entry)
    if (item.playlist !== undefined) profile.folderLists.push({ folder: text(item.name), list: listId(item.playlist) })
  }
  check(profile.tracks.every(track => !track.folder || folders.has(track.folder)))
  profile.favorites = refs(data.favorites)
  const play = record(data.playback)
  if (play.current !== undefined) profile.current = trackId(play.current)
  profile.position = number(play.position, 0, Number.MAX_SAFE_INTEGER)
  profile.playingList = play.playlist === 'library' ? 'library' : listId(play.playlist ?? data.selected)
  if (play.folder !== undefined) profile.playingFolder = text(play.folder)
  if (play.matches !== undefined) profile.playingMatches = refs(play.matches)
  if (play.mix !== undefined) profile.playingMix = text(play.mix)
  profile.requests = refs(play.requests)
  profile.remaining = refs(play.remaining)
  profile.history = refs(play.history)
  return restoreProfile(profile)
}
