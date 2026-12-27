import test from 'node:test'
import assert from 'node:assert/strict'
import { exportProfile, importProfile } from '../src/backup.ts'
import { describe } from '../src/files.ts'
import { mergeTracks, newProfile } from '../src/model.ts'

function library() {
  const tracks = [
    describe('Music/電車/Track A.mp3', 'Music'),
    describe('Music/Track B.flac', 'Music')
  ]
  let p = mergeTracks(newProfile('Home'), tracks, 'Music')
  const other = describe('Local.wav', undefined, { size: 250, lastModified: 18000000 })
  p = mergeTracks(p, [other])
  const [a, b] = tracks
  a.duration = 84
  a.artist = 'Mira'
  a.album = 'Train'
  p.lists.push({ id: 'list2', name: 'Faves', tracks: [b.id, other.id] })
  return {
    ...p, list: 'list2', skin: 'Lagoon', finish: 'Walnut', visual: 'Aurora', roomMode: 'Aurora',
    eq: true, cacheMiB: 128, networkBlocks: 8, clearOnChange: false, ambience: true,
    savedEQ: [{ name: 'Café', gains: [...p.gains], preamp: -4 }], preset: 'Café',
    current: a.id, playingList: 'library', playingMatches: [a.id, b.id], playingMix: 'Mix',
    requests: [other.id], remaining: [b.id], favorites: [b.id], history: [b.id, other.id, b.id]
  }
}

test('backup round trip preserves music references while isolating new profiles and linked lists', () => {
  const original = library()
  const json = exportProfile(original, 32.5)
  const copy = importProfile(json)
  assert.notEqual(copy.id, original.id)
  assert.notEqual(copy.list, original.list)
  assert.equal(copy.folderLists[0].list, copy.lists[0].id)
  assert.equal(copy.list, copy.lists[1].id)
  assert.deepEqual(copy.tracks, original.tracks)
  assert.equal(copy.position, 32.5)
  assert.equal(exportProfile(copy), json)
  assert.notEqual(importProfile(json).id, copy.id)
})

test('only allowlisted data is portable and no session details are accepted', () => {
  const p = library()
  p.connection = 'PRIVATE'
  p.tracks[0].file = 'PRIVATE'
  p.savedEQ[0].debug = 'PRIVATE'
  p.lists[0].hidden = 'PRIVATE'
  const json = exportProfile(p)
  assert.doesNotMatch(json, /PRIVATE/)
  const data = JSON.parse(json)
  data.id = 'PRIVATE'
  data.settings.connection = 'PRIVATE'
  data.tracks[0].stream = 'PRIVATE'
  const copy = importProfile(JSON.stringify(data))
  assert.doesNotMatch(JSON.stringify(copy), /PRIVATE/)
})

test('reject damaged, incompatible or unsafe backups before any changes are applied', () => {
  const json = exportProfile(library())
  for (const alter of [
    b => { b.version = 10 }, b => { b.format = 'unknown' }, b => { b.tracks[0].path = 'Music/../track.flac' },
    b => { b.tracks[0].path = '/local/other/track' }, b => { b.settings.volume = 2 },
    b => { b.settings.preamp = 18 }, b => { b.settings.gains.pop() }, b => { b.settings.savedEQ[0].name = 'Custom' },
    b => { b.playlists[0].tracks[0] = 31 }, b => { b.playback.current = -1 },
    b => { b.playback.history = 'no' }, b => { b.folders = [] }, b => { b.tracks.push(b.tracks[0]) },
    b => { b.playlists = [] }, b => { b.name = '' }, b => { b.tracks[2].path = 'https://example.com/a.wav' }
  ]) {
    const data = JSON.parse(json)
    alter(data)
    assert.throws(() => importProfile(JSON.stringify(data)))
  }
  assert.throws(() => importProfile('{'))
})

test('a clean profile and a 5000-track library survive compact backup and restore', () => {
  const p = newProfile('Personal')
  assert.equal(exportProfile(importProfile(exportProfile(p))), exportProfile(p))
  const items = Array.from({ length: 5000 }, (_, i) => describe('Music/Collection/Track ' + i + '.flac', 'Music'))
  const many = mergeTracks(p, items, 'Music')
  many.favorites = many.lists[0].tracks
  const json = exportProfile(many)
  assert.ok(json.length < 1024 * 1024)
  const copy = importProfile(json)
  assert.deepEqual(copy.favorites, many.favorites)
  assert.deepEqual(copy.lists[0].tracks, many.lists[0].tracks)
})
