import test from 'node:test'
import assert from 'node:assert/strict'
import { matchTracks } from '../src/search.ts'
import { colors, saturationCurve, toneSettings } from '../src/sound.ts'
import { mergeTracks, newProfile, restoreProfile, skins } from '../src/model.ts'
import { selectTrack, sourceOrder, addToPlaylist, deletePlaylist } from '../src/queue.ts'

const song = (id, title = id) => ({ id, title, path: 'Music/Session/' + id + '.wav', folder: 'Music', source: 'Music' })
const collection = () => mergeTracks(newProfile('Music'), ['a', 'b', 'c', 'd'].map(id => song(id)), 'Music')

test('search folds accents, punctuation, transpositions, short omissions, and mixed metadata terms', () => {
  const track = { ...song('Demo-02', 'Café — Midnight Transit'), artist: 'Léo', album: 'After Hours' }
  for (const query of ['cafe', 'café_midnig', 'midngiht', 'trnsit', 'transiit', 'leo transitt hours', 'sesion cafe', 'midnighttransit', 'midnigt']) {
    assert.ok(Number.isFinite(matchTracks(query)(track)), query)
  }
  for (const query of ['zxq', 'cafe absent', '04', 'xéo', 'monument', '1234']) {
    assert.equal(matchTracks(query)(track), Infinity, query)
  }
})

test('search puts literal titles above prefixes, path matches and typos and keeps digits literal', () => {
  const rank = matchTracks('light')
  const scores = [song('a', 'Light'), song('b', 'Light show'), song('light', 'Ocean'), song('c', 'Ligth')].map(rank)
  assert.deepEqual(scores, [...scores].sort((a, b) => a - b))
  assert.equal(matchTracks('demo 3599')(song('Demo 3598')), Infinity)
})

test('only the source playlist follows a share on refresh, even with a different active playlist', () => {
  let p = collection()
  const first = p.list
  p.lists.push({ id: 'mix', name: 'Mix', tracks: [] })
  p = { ...p, list: 'mix' }
  p = mergeTracks(p, [...p.tracks, song('e')], 'Music')
  assert.deepEqual(p.lists[1].tracks, [])
  assert.deepEqual(p.lists[0].tracks, ['a', 'b', 'c', 'd', 'e'])
  p = addToPlaylist(p, 'mix', ['b', 'a', 'b'])
  p = addToPlaylist(p, 'mix', ['a', 'c'])
  assert.deepEqual(p.lists[1].tracks, ['b', 'a', 'c'])
  p = selectTrack(p, 'a', 'mix')
  p = addToPlaylist(p, 'mix', ['d', 'e', 'a'])
  assert.deepEqual(p.remaining, ['c', 'd', 'e'])
  p = deletePlaylist(p)
  assert.equal(p.list, first)
  assert.equal(p.current, 'a')
  assert.equal(p.tracks.length, 5)
  assert.deepEqual(p.remaining, [])
  assert.equal(deletePlaylist(p), p)
})

test('library playback includes unlisted tracks and survives deleting a linked playlist', () => {
  let p = collection()
  p.lists.push({ id: 'mix', name: 'Mix', tracks: ['d'] })
  p = selectTrack(p, 'a', 'library', 'Music/Session')
  p = deletePlaylist(p)
  p = mergeTracks(p, [...p.tracks, song('e')], 'Music')
  assert.deepEqual(p.lists[0].tracks, ['d'])
  assert.deepEqual(sourceOrder(p), ['a', 'b', 'c', 'd', 'e'])
  assert.deepEqual(p.remaining, ['b', 'c', 'd', 'e'])
})

test('profile upgrades preserve skins, infer folder ownership and start dry', () => {
  const p = collection()
  delete p.folderLists
  delete p.savedEQ
  delete p.tone
  delete p.amount
  for (const skin of skins) {
    const restored = restoreProfile({ ...p, skin })
    assert.equal(restored.skin, skin)
    assert.equal(restored.tone, 'Off')
    assert.equal(restored.amount, 75)
    assert.deepEqual(restored.savedEQ, [])
    assert.deepEqual(restored.folderLists, [{ folder: 'Music', list: p.list }])
  }
})

test('each tone blends to a transparent signal at zero, with bounded gain and saturation', () => {
  for (const tone of Object.keys(colors)) {
    const dry = toneSettings({ tone, amount: 0 })
    assert.ok(dry.gains.every(db => db === 0))
    assert.ok(dry.wet === 0 && dry.trim === 0)
    const full = toneSettings({ tone, amount: 100 })
    assert.ok(full.gains.every(db => Math.abs(db) <= 6))
    assert.ok(full.trim <= 0 && full.wet >= 0 && full.wet <= .5)
    assert.deepEqual(toneSettings({ tone, amount: 200 }), full)
    assert.equal(toneSettings({ tone, amount: 50 }).wet, full.wet / 2)
  }
  const curve = saturationCurve()
  assert.equal(curve[0], -1)
  assert.equal(curve[(curve.length - 1) / 2], 0)
  assert.equal(curve.at(-1), 1)
  assert.ok(curve.every((sample, i) => sample === -curve[curve.length - 1 - i]))
})
