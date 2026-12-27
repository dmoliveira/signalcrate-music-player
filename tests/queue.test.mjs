import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeTracks, newProfile, restoreProfile } from '../src/model.ts'
import {
  addToPlaylist, enqueue, jumpToQueued, moveQueued, nextTrack, previousTrack, removeQueued, selectTrack, toggleFavorite,
  toggleShuffle, updateList, sourceOrder
} from '../src/queue.ts'

const songs = ['a', 'b', 'c', 'd']
const available = new Set(songs)
function playlist() {
  const items = songs.map(id => ({ id, title: id, path: 'NAS/' + id + '.mp3', folder: 'NAS', source: 'NAS' }))
  return mergeTracks(newProfile('Listener'), items, 'NAS')
}

test('play next takes priority, moving a queued song does not duplicate it, and Previous can be undone', () => {
  let p = playlist()
  p = selectTrack(p, 'a', p.list)
  p = enqueue(enqueue(p, 'c', true), 'c', true)
  p = enqueue(p, 'b', false)
  assert.deepEqual(p.requests, ['c'])
  assert.deepEqual(p.remaining, ['d', 'b'])
  p = nextTrack(p, available, true)
  assert.equal(p.current, 'c')
  p = previousTrack(p)
  assert.equal(p.current, 'a')
  assert.equal(nextTrack(p, available).current, 'c')
  assert.equal(jumpToQueued(p, 'b').remaining.length, 0)
})

test('automatic advance skips offline tracks and stops if the entire source is missing', () => {
  const list = playlist()
  const p = selectTrack(list, 'a', list.list)
  assert.equal(nextTrack(p, new Set(['d']), true).current, 'd')
  assert.equal(nextTrack(p, new Set(['d'])).current, 'b')
  assert.equal(nextTrack({ ...p, repeat: 'One' }, available, true).current, 'a')
  assert.equal(nextTrack({ ...p, repeat: 'All' }, new Set(), true), undefined)
  const last = selectTrack(list, 'd', list.list)
  assert.equal(nextTrack(last, available, true), undefined)
  assert.equal(nextTrack({ ...last, repeat: 'All' }, available, true).current, 'a')
})

test('shuffle plays each song once, keeps priority requests and updates the queue on edits', () => {
  let p = playlist()
  p = selectTrack(p, 'a', p.list)
  p = toggleShuffle(enqueue(p, 'd', true))
  assert.deepEqual(p.requests, ['d'])
  assert.deepEqual([...p.remaining].sort(), ['b', 'c'])
  assert.equal(nextTrack(p, available).current, 'd')
  p = toggleShuffle(p)
  p = updateList(p, ['a', 'c', 'd'])
  assert.deepEqual(p.remaining, ['c'])
})

test('favorites and copying a song between playlists leave the playing source intact', () => {
  let p = playlist()
  p = selectTrack(p, 'a', p.list)
  p.lists.push({ id: 'new', name: 'New list', tracks: [] })
  p = toggleFavorite(p, 'b')
  p = addToPlaylist(addToPlaylist(p, 'new', 'b'), 'new', 'b')
  assert.deepEqual(p.lists[1].tracks, ['b'])
  assert.deepEqual(p.remaining, ['b', 'c', 'd'])
  assert.equal(p.current, 'a')
  p = selectTrack(p, 'b', 'favorites')
  assert.deepEqual(p.remaining, [])
  assert.deepEqual(toggleFavorite(p, 'b').favorites, [])
})

test('legacy profiles resume a playlist in order and keep saved settings', () => {
  const p = playlist()
  p.current = 'b'
  p.position = 14
  p.skin = 'Ultraviolet'
  delete p.remaining
  delete p.requests
  delete p.history
  delete p.favorites
  delete p.rate
  const restored = restoreProfile(p)
  assert.deepEqual(restored.remaining, ['c', 'd'])
  assert.equal(restored.position, 14)
  assert.equal(restored.rate, 1)
  assert.equal(restored.skin, 'Ultraviolet')
  assert.deepEqual(restored.requests, [])
})
test('a folder selection keeps autoplay, repeat, shuffle and refresh inside that folder', () => {
  let p = playlist()
  p.tracks[1].path = 'NAS/Album/b.mp3'
  p.tracks[2].path = 'NAS/Album/c.mp3'
  p = selectTrack(p, 'b', p.list, 'NAS/Album')
  assert.deepEqual(p.remaining, ['c'])
  assert.deepEqual(sourceOrder(p), ['b', 'c'])
  assert.deepEqual(toggleShuffle(p).remaining, ['c'])
  const last = nextTrack(p, available, true)
  assert.equal(nextTrack(last, available, true), undefined)
  assert.equal(nextTrack({ ...last, repeat: 'All' }, available, true).current, 'b')
  const update = mergeTracks(p, [
    ...p.tracks, { ...p.tracks[0], id: 'e', path: 'NAS/e.mp3' },
    { ...p.tracks[1], id: 'f', path: 'NAS/Album/f.mp3' }
  ], 'NAS')
  assert.deepEqual(update.remaining, ['c', 'f'])
  assert.deepEqual(selectTrack(update, 'c', p.list).remaining, ['d', 'e', 'f'])
})
test('animation settings preserve old opt-outs and default to the system preference', () => {
  const p = playlist()
  assert.equal(restoreProfile({ ...p, animations: true }).animations, 'system')
  assert.equal(restoreProfile({ ...p, animations: false }).animations, 'off')
  assert.equal(restoreProfile({ ...p, animations: 'always' }).animations, 'always')
  assert.equal(restoreProfile({ ...p, animations: 'off' }).animations, 'off')
})

test('an item crossing the priority boundary is the only one to change groups', () => {
  const before = { requests: ['a', 'b'], remaining: ['c', 'd'] }
  assert.deepEqual(moveQueued(before, 3, 1), { requests: ['a', 'd', 'b'], remaining: ['c'] })
  assert.deepEqual(moveQueued(before, 0, 2), { requests: ['b'], remaining: ['c', 'a', 'd'] })
  assert.deepEqual(moveQueued(before, 1, 0), { requests: ['b', 'a'], remaining: ['c', 'd'] })
  assert.deepEqual(moveQueued(before, 3, 2), { requests: ['a', 'b'], remaining: ['d', 'c'] })
  assert.equal(moveQueued(before, -1, 0), before)
  assert.equal(moveQueued(before, 0, 4), before)
  assert.deepEqual(before, { requests: ['a', 'b'], remaining: ['c', 'd'] })
})

test('editing and saving the queue leaves the original playlist and current audio intact', () => {
  const source = playlist()
  const p = enqueue(selectTrack(source, 'a', source.list), ['b', 'd', 'c'], true)
  const cleaned = removeQueued(p, new Set(['d']))
  assert.deepEqual(cleaned, { requests: ['b', 'c'], remaining: [] })
  const ordered = moveQueued(cleaned, 0, 1)
  const saved = addToPlaylist({
    ...p, ...ordered, lists: [...p.lists, { id: 'snapshot', name: 'Tonight', tracks: [] }]
  }, 'snapshot', [...ordered.requests, ...ordered.remaining])
  assert.deepEqual(saved.lists[0].tracks, songs)
  assert.deepEqual(saved.lists[1].tracks, ['c', 'b'])
  assert.equal(saved.current, 'a')
  assert.equal(nextTrack(saved, available).current, 'c')
  assert.deepEqual(removeQueued({ requests: ['a', 'b'], remaining: ['c', 'd'] }, new Set(['b', 'd'])),
    { requests: ['a'], remaining: ['c'] })
})
