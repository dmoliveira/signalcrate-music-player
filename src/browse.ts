import { trackFolder, type Profile, type Track } from './model.ts'
import { shuffled } from './queue.ts'
import { matchTracks } from './search.ts'

export type Collection = {
  key: string
  kind: 'folder' | 'playlist' | 'fresh' | 'recent' | 'favorites'
  title: string
  path: string
  ids: string[]
}

export function foldersFor(tracks: Track[]): Collection[] {
  const folders = new Map<string, Collection>()
  for (const track of tracks) {
    const path = trackFolder(track)
    let item = folders.get(path)
    if (!item) {
      item = { key: 'folder:' + path, kind: 'folder', path, title: path.split('/').pop() || 'Local files', ids: [] }
      folders.set(path, item)
    }
    item.ids.push(track.id)
  }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  return [...folders.values()].sort((a, b) => collator.compare(a.title, b.title) || collator.compare(a.path, b.path))
}

export function playlistsFor(lists: Profile['lists']): Collection[] {
  return lists.filter(list => list.tracks.length).map(list => ({
    key: 'list:' + list.id, kind: 'playlist', title: list.name, ids: list.tracks, path: ''
  }))
}

export function recentIds(current: string | undefined, history: string[]) {
  return [...new Set([...(current ? [current] : []), ...history.slice().reverse()])]
}

export function pickTracks(available: Set<string>, recent: string[], random = Math.random) {
  const played = new Set(recent)
  return shuffled([...available].filter(id => !played.has(id)), random).slice(0, 25)
}

export function filterByName<T extends Pick<Track, 'title' | 'path'>>(items: T[], search: string) {
  if (!search.trim()) return items
  const score = matchTracks(search.trim())
  return items.map(item => ({ item, score: score(item) }))
    .filter(entry => Number.isFinite(entry.score))
    .sort((a, b) => a.score - b.score)
    .map(entry => entry.item)
}
