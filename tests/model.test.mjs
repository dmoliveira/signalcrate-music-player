import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeTracks, moveTrack, newProfile, formatTime } from '../src/model.ts'

test('a folder refresh preserves the order and exclusions of the playlist', () => {
  const folder = 'Home NAS'
  const song = id => ({ id, source: folder, title: id, folder, path: folder + '/' + id })
  const profile = mergeTracks(newProfile('Music'), ['a', 'b', 'c'].map(song), folder)
  profile.lists[0].tracks = ['c', 'a']
  const updated = mergeTracks(profile, ['a', 'b', 'c', 'd'].map(song), folder)
  assert.deepEqual(updated.lists[0].tracks, ['c', 'a', 'd'])
  assert.deepEqual(mergeTracks(updated, ['a', 'b', 'd'].map(song), folder).lists[0].tracks, ['a', 'd'])
})

test('profiles own independent settings and track lists', () => {
  const first = newProfile('One')
  const second = newProfile('Two')
  first.gains[0] = 10
  first.lists[0].tracks.push('song')
  assert.equal(second.gains[0], 0)
  assert.deepEqual(second.lists[0].tracks, [])
  assert.notEqual(first.id, second.id)
})

test('reordering preserves all tracks and ignores invalid positions', () => {
  const ids = ['a', 'b', 'c']
  assert.deepEqual(moveTrack(ids, 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moveTrack(ids, -1, 0), ids)
  assert.deepEqual(ids, ['a', 'b', 'c'])
})

test('time display handles long recordings and unknown lengths', () => {
  assert.equal(formatTime(3743), '1:02:23')
  assert.equal(formatTime(61), '1:01')
  assert.equal(formatTime(undefined), '–:––')
})
