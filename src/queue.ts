import { moveTrack, trackFolder, type Profile } from './model.ts'

export function shuffled(ids: string[], random = Math.random) {
  const order = [...ids]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const value = order[i]
    order[i] = order[j]
    order[j] = value
  }
  return order
}

export function sourceOrder(profile: Profile, list = profile.playingList || profile.list) {
  if (profile.playingMatches && list === profile.playingList) return profile.playingMatches
  if (list === 'favorites') return profile.favorites
  const ids = list === 'library' ? profile.tracks.map(item => item.id) : profile.lists.find(item => item.id === list)?.tracks || []
  if (!profile.playingFolder || list !== profile.playingList) return ids
  const folder = new Set(profile.tracks.filter(track => trackFolder(track) === profile.playingFolder).map(track => track.id))
  return ids.filter(id => folder.has(id))
}

function remember(profile: Profile, id: string) {
  return profile.current && profile.current !== id
    ? [...profile.history.slice(-99), profile.current]
    : profile.history
}

export function selectTrack(profile: Profile, id: string, list: string, folder?: string, matches?: string[], mix?: string): Profile {
  const selected = { ...profile, playingList: list, playingFolder: folder, playingMatches: matches, playingMix: matches ? mix : undefined }
  const order = sourceOrder(selected)
  const requests = profile.requests.filter(track => track !== id)
  const manual = new Set(requests)
  const candidates = profile.shuffle
    ? shuffled(order.filter(track => track !== id))
    : order.slice(order.indexOf(id) + 1)
  return {
    ...selected, current: id, position: 0, requests,
    history: remember(profile, id), remaining: candidates.filter(track => !manual.has(track))
  }
}

export function enqueue(profile: Profile, ids: string | string[], next: boolean): Profile {
  const incoming = new Set(typeof ids === 'string' ? [ids] : ids)
  const requests = profile.requests.filter(id => !incoming.has(id))
  const remaining = profile.remaining.filter(id => !incoming.has(id))
  return {
    ...profile, requests: next ? [...incoming, ...requests] : requests,
    remaining: next ? remaining : [...remaining, ...incoming]
  }
}

export type Queue = Pick<Profile, 'requests' | 'remaining'>

export function moveQueued(queue: Queue, from: number, to: number): Queue {
  const ids = [...queue.requests, ...queue.remaining]
  const moved = moveTrack(ids, from, to)
  if (ids === moved) return queue
  // Only the dragged track changes its priority when crossing the boundary.
  let cut = queue.requests.length
  if (from < cut && to >= cut) cut--
  else if (from >= cut && to < cut) cut++
  return { requests: moved.slice(0, cut), remaining: moved.slice(cut) }
}

export function removeQueued(queue: Queue, ids: ReadonlySet<string>): Queue {
  const keep = (id: string) => !ids.has(id)
  return { requests: queue.requests.filter(keep), remaining: queue.remaining.filter(keep) }
}

export function toggleShuffle(profile: Profile): Profile {
  const order = sourceOrder(profile)
  const listed = new Set(order)
  const extras = profile.remaining.filter(id => !listed.has(id))
  const played = new Set([...profile.history, ...profile.requests, profile.current])
  const remaining = profile.shuffle
    ? order.slice(order.indexOf(profile.current || '') + 1)
    : shuffled(order)
  return { ...profile, shuffle: !profile.shuffle, remaining: [...remaining.filter(id => !played.has(id)), ...extras] }
}

export function nextTrack(profile: Profile, available: Pick<ReadonlySet<string>, 'has'>, ended = false): Profile | undefined {
  if (ended && profile.current && profile.repeat === 'One' && available.has(profile.current)) {
    return { ...profile, position: 0 }
  }
  const requests = [...profile.requests]
  let remaining = [...profile.remaining]
  if (!profile.current && !remaining.length) {
    const order = sourceOrder(profile, profile.list)
    const manual = new Set(requests)
    remaining = order.filter(track => !manual.has(track))
    if (profile.shuffle) remaining = shuffled(remaining)
  }
  let next: string | undefined
  // Stop at an inaccessible entry on manual navigation, but never stall automatic advance.
  while (!next && (requests.length || remaining.length)) {
    const id = requests.shift() || remaining.shift()!
    if (!ended || available.has(id)) next = id
  }
  if (!next && profile.repeat === 'All') {
    const order = sourceOrder(profile)
    remaining = profile.shuffle ? shuffled(order) : [...order]
    if (remaining.length > 1 && remaining[0] === profile.current) remaining.push(remaining.shift()!)
    while (remaining.length && !next) {
      const id = remaining.shift()!
      if (!ended || available.has(id)) next = id
    }
  }
  if (!next) return undefined
  return {
    ...profile, current: next, position: 0, requests, remaining, history: remember(profile, next),
    playingList: profile.current ? profile.playingList : profile.list
  }
}

export function previousTrack(profile: Profile): Profile | undefined {
  const last = profile.history.at(-1)
  if (!last) {
    const order = sourceOrder(profile)
    const i = order.indexOf(profile.current || '')
    const previous = order[i - 1] || (profile.repeat === 'All' ? order.at(-1) : undefined)
    return previous ? selectTrack(profile, previous, profile.playingList || profile.list, profile.playingFolder, profile.playingMatches, profile.playingMix) : undefined
  }
  const requests = profile.requests.filter(id => id !== last && id !== profile.current)
  if (profile.current && profile.current !== last) requests.unshift(profile.current)
  const remaining = profile.remaining.filter(id => id !== last && id !== profile.current)
  return { ...profile, history: profile.history.slice(0, -1), current: last, position: 0, requests, remaining }
}

export function jumpToQueued(profile: Profile, id: string): Profile {
  const priority = profile.requests.indexOf(id)
  const rest = profile.remaining.indexOf(id)
  if (priority < 0 && rest < 0) return profile
  return {
    ...profile, current: id, position: 0, history: remember(profile, id),
    requests: priority >= 0 ? profile.requests.slice(priority + 1) : [],
    remaining: priority >= 0 ? profile.remaining : profile.remaining.slice(rest + 1)
  }
}

export function updateList(profile: Profile, ids: string[]): Profile {
  const lists = profile.lists.map(item => item.id === profile.list ? { ...item, tracks: ids } : item)
  if (profile.playingList !== profile.list) return { ...profile, lists }
  const before = new Set(sourceOrder(profile))
  const permitted = new Set(ids)
  const remaining = profile.remaining.filter(id => !before.has(id) || permitted.has(id))
  if (profile.playingMatches) {
    return { ...profile, lists, remaining, playingMatches: profile.playingMatches.filter(id => permitted.has(id)) }
  }
  if (profile.shuffle || !profile.current) return { ...profile, lists, remaining }
  const queued = new Set(remaining)
  const extra = remaining.filter(id => !permitted.has(id))
  return { ...profile, lists, remaining: [...ids.filter(id => queued.has(id)), ...extra] }
}

export function addToPlaylist(profile: Profile, list: string, ids: string | string[]): Profile {
  const target = profile.lists.find(item => item.id === list)
  if (!target) return profile
  const present = new Set(target.tracks)
  const incoming = new Set(typeof ids === 'string' ? [ids] : ids)
  const added = [...incoming].filter(id => !present.has(id))
  if (!added.length) return profile
  const lists = profile.lists.map(item => item.id === list ? { ...item, tracks: [...item.tracks, ...added] } : item)
  if (!profile.current || profile.playingList !== list || profile.playingMatches) return { ...profile, lists }
  const excluded = new Set([profile.current, ...profile.requests, ...profile.remaining])
  const scope = profile.playingFolder ? new Set(sourceOrder({ ...profile, lists })) : undefined
  const upcoming = added.filter(id => !excluded.has(id) && (!scope || scope.has(id)))
  return { ...profile, lists, remaining: [...profile.remaining, ...upcoming] }
}

export function deletePlaylist(profile: Profile): Profile {
  const lists = profile.lists.filter(item => item.id !== profile.list)
  if (!lists.length) return profile
  const folderLists = profile.folderLists.filter(item => item.list !== profile.list)
  // A deletion never interrupts the current song or discards explicit play-next requests.
  const change = profile.playingList === profile.list
    ? { playingList: lists[0].id, playingFolder: undefined, playingMatches: undefined, playingMix: undefined, remaining: [] } : {}
  return { ...profile, lists, list: lists[0].id, folderLists, ...change }
}

export function toggleFavorite(profile: Profile, id: string): Profile {
  const favorites = profile.favorites.includes(id)
    ? profile.favorites.filter(track => track !== id) : [...profile.favorites, id]
  if (profile.playingList === 'favorites' && !favorites.includes(id)) {
    return { ...profile, favorites, remaining: profile.remaining.filter(track => track !== id),
      playingMatches: profile.playingMatches?.filter(track => track !== id) }
  }
  return { ...profile, favorites }
}
