import test from 'node:test'
import assert from 'node:assert/strict'
import { exportM3U, importM3U } from '../src/m3u.ts'
import { mergeTracks, newProfile, restoreProfile } from '../src/model.ts'
import { addToPlaylist, enqueue, nextTrack, previousTrack, selectTrack, sourceOrder, toggleFavorite, toggleShuffle, updateList } from '../src/queue.ts'

const track = (id, path) => ({ id, path, title: id, folder: 'Music', source: 'Music' })
const tracks = [track('a', 'Music/One/Intro.mp3'), track('b', 'Music/Two/Intro.mp3'),
  track('c', 'Music/One/Café #1.flac'), track('d', 'Music/Two/Snowfall.mp3')]
const index = new Map(tracks.map(t => [t.id, t]))
const library = () => mergeTracks(newProfile('Desk'), tracks, 'Music')

test('M3U8 round trip retains order, accents and same-name tracks in separate folders', () => {
  const list = { name: 'A / B', tracks: ['c', 'b', 'a'] }
  const data = exportM3U(list, index)
  assert.deepEqual(importM3U('\uFEFF' + data, tracks), {
    name: 'A / B', ids: ['c', 'b', 'a'], duplicates: 0, ambiguous: 0, missing: 0
  })
  assert.match(data, /\.\/Music\/One\/Café #1.flac/)
  assert.doesNotMatch(data, /127\.0\.0\.1|blob:|\/local\//)
})

test('imports paths from Macs, mapped drives, UNC shares and file URLs without guessing collisions', () => {
  const data = [
    '#EXTM3U', '#EXTINF:95,Intro', 'D:\\Library\\Two\\Intro.mp3', '\\\\nas\\Music\\One\\intro.mp3',
    'file:///Volumes/share/One/Cafe%CC%81%20%231.flac', '/Music/Two/Snowfall.mp3',
    'smb://nas/share/Music/Two/Intro.mp3', 'intro.mp3', 'Missing.wav', 'https://example.org/Snowfall.mp3'
  ].join('\n')
  assert.deepEqual(importM3U(data, tracks), {
    name: '', ids: ['b', 'a', 'c', 'd'], duplicates: 1, ambiguous: 1, missing: 2
  })
})

test('playlist export rejects line breaks in paths and keeps comments on one line', () => {
  const list = { name: 'Mix\nitem', tracks: ['a'] }
  const sample = { ...tracks[0], title: 'Demo\r\nfake.mp3' }
  const data = exportM3U(list, new Map([['a', sample]]))
  assert.equal(data.split('\n').length, 5)
  assert.throws(() => exportM3U(list, new Map([['a', { ...sample, path: 'test\nextra.mp3' }]])))
})

test('search playback preserves relevance order through resume, shuffle, repeat and a share refresh', () => {
  const p = library()
  let selected = selectTrack(p, 'b', p.list, undefined, ['b', 'd', 'a'])
  assert.deepEqual(selected.remaining, ['d', 'a'])
  selected = restoreProfile(selected)
  assert.deepEqual(sourceOrder(selected), ['b', 'd', 'a'])
  assert.deepEqual(toggleShuffle(selected).remaining.sort(), ['a', 'd'])
  const last = nextTrack(nextTrack(selected, index), index)
  assert.equal(last.current, 'a')
  assert.equal(nextTrack({ ...last, repeat: 'All' }, index).current, 'b')
  assert.equal(previousTrack(selected), undefined)
  const more = mergeTracks(selected, [...tracks, track('e', 'Music/Extra.mp3')], 'Music')
  assert.deepEqual(more.remaining, ['d', 'a'])
  const fewer = mergeTracks(more, tracks.slice(1), 'Music')
  assert.deepEqual(sourceOrder(fewer), ['b', 'd'])
  const back = selectTrack(fewer, 'b', p.list)
  assert.deepEqual(sourceOrder(back), ['b', 'c', 'd'])
})

test('playlist edits and favorites respect a playing search', () => {
  const p = library()
  let selected = selectTrack(p, 'a', p.list, undefined, ['a', 'b', 'c'])
  selected = updateList(selected, ['c', 'a', 'd'])
  assert.deepEqual(selected.remaining, ['c'])
  selected = addToPlaylist(selected, p.list, 'b')
  assert.deepEqual(sourceOrder(selected), ['a', 'c'])
  const favorites = selectTrack({ ...p, favorites: ['a', 'b', 'c'] }, 'c', 'favorites', undefined, ['c', 'b'])
  const changed = toggleFavorite(favorites, 'b')
  assert.deepEqual(changed.remaining, [])
  assert.deepEqual(changed.playingMatches, ['c'])
})

test('bulk play-next moves a group in order without duplicating automatic or requested entries', () => {
  const p = library()
  const active = selectTrack(p, 'a', 'library')
  const queued = enqueue(enqueue(active, 'c', true), ['d', 'b', 'd'], true)
  assert.deepEqual(queued.requests, ['d', 'b', 'c'])
  assert.deepEqual(queued.remaining, [])
  const later = enqueue(queued, ['c', 'd'], false)
  assert.deepEqual(later.requests, ['b'])
  assert.deepEqual(later.remaining, ['c', 'd'])
})

test('old profiles get Vinyl and selected listening views persist independently', () => {
  const p = library()
  delete p.roomMode
  assert.equal(restoreProfile(p).roomMode, 'Vinyl')
  for (const roomMode of ['Ribbon', 'Spectrum']) {
    assert.equal(restoreProfile({ ...p, roomMode }).roomMode, roomMode)
  }
})
