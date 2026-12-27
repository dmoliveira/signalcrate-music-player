import type { Profile, Track } from './model.ts'
import { matchTracks } from './search.ts'

// A one-off selection leaves the current folder, mix and upcoming order intact.
export function playOnce(p: Profile, id: string): Profile {
  if (p.current === id) return p
  return {
    ...p, current: id, position: 0,
    history: p.current ? [...p.history.slice(-99), p.current] : p.history,
    requests: p.requests.filter(key => key !== id), remaining: p.remaining.filter(key => key !== id)
  }
}

export function jumpResults(query: string, index: ReadonlyMap<string, Track>, available: ReadonlySet<string>,
  p: Pick<Profile, 'current' | 'history' | 'requests' | 'remaining' | 'favorites'>) {
  if (!query.trim()) {
    const ids = new Set([...p.history.slice(-8).reverse(), ...p.requests.slice(0, 4), ...p.favorites.slice(0, 6),
      ...p.remaining.slice(0, 6)])
    if (p.current) ids.delete(p.current)
    for (const id of index.keys()) {
      if (ids.size >= 12) break
      if (p.current !== id) ids.add(id)
    }
    if (!ids.size && p.current) ids.add(p.current)
    return [...ids].flatMap(id => index.get(id) ?? [])
  }
  const match = matchTracks(query.trim())
  const hits: { item: Track; score: number; offline: number }[] = []
  for (const item of index.values()) {
    const score = match(item)
    if (Number.isFinite(score)) hits.push({ item, score, offline: Number(!available.has(item.id)) })
  }
  return hits.sort((a, b) => a.score - b.score || a.offline - b.offline).map(hit => hit.item)
}
