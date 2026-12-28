import test from 'node:test'
import assert from 'node:assert/strict'
import { allTracks, catalog, fileType, followFolder, nameTaken, restoreSources, saveSelection, trackContext, uniqueName } from '../src/catalog.ts'
import { describe } from '../src/files.ts'
import { mergeTracks, newProfile, restoreProfile } from '../src/model.ts'
import { selectTrack } from '../src/queue.ts'

const tracks = ['Jam/1/master.flac','Jam/1/preview.mp3','Jam/10/MASTER.FLAC','Jam/10/preview.mp3',
  'Jam/10/Edit/master.flac','Jam/10/source.flac','Jam 2/1/reference.wav'].map(path => describe(path, path.split('/')[0]))

test('nested folders count descendants once and preserve exact boundaries, including numeric prefixes', () => {
  assert.deepEqual(catalog(tracks, allTracks).children, [['Jam', 6], ['Jam 2', 1]])
  const result = catalog(tracks, { ...allTracks, directory: 'Jam' })
  assert.deepEqual(result.children, [['1', 2], ['10', 4]])
  assert.deepEqual(result.filenames, [['master', 3], ['preview', 2]])
  assert.deepEqual(result.formats, [['FLAC', 4], ['MP3', 2]])
  assert.deepEqual(catalog(tracks, { ...allTracks, directory: 'Jam/1' }).matches, tracks.slice(0,2))
  assert.equal(catalog(tracks, { ...allTracks, directory: 'Jam/10' }).total, 4)
})

test('combine an exact filename, audio type, and fuzzy title without touching track data', () => {
  const tagged = { ...tracks[0], title: 'Moonlight', artist: 'Duo' }
  const criteria = { ...allTracks, filename: 'master', format: 'FLAC', query: 'moonlgiht' }
  assert.deepEqual(catalog([tagged, ...tracks.slice(1)], criteria).matches, [tagged])
  assert.equal(catalog(tracks, { ...criteria, query: '', format: 'MP3' }).matches.length, 0)
  assert.equal(trackContext(tagged), 'Duo')
  assert.equal(trackContext(tracks[4]), 'Edit')
  assert.equal(fileType(tracks[2]), 'FLAC')
  assert.equal(trackContext(describe('solo.ogg')), 'Local files')
})

test('building a mix indexes the source but does not attach an unfiltered folder to it', () => {
  const original = newProfile('DJ')
  const source = { folder: 'Jam', tracks: tracks.slice(0,6) }
  const ids = source.tracks.filter(item => item.title.toLowerCase() === 'master').map(item => item.id)
  let profile = saveSelection(original, [...ids, ...ids, 'missing'], 'Best takes', source)
  assert.equal(profile.tracks.length, 6)
  assert.deepEqual(profile.lists[0].tracks, [])
  assert.deepEqual(profile.lists[1].tracks, ids)
  assert.deepEqual(profile.folderLists, [])
  profile = selectTrack(profile, ids[0], profile.list)
  profile = mergeTracks(restoreProfile(profile), [...source.tracks, describe('Jam/20/reference.ogg', 'Jam')], 'Jam')
  assert.deepEqual(profile.lists[1].tracks, ids)
  assert.deepEqual(profile.remaining, ids.slice(1))
  const again = saveSelection(profile, ids, undefined, source)
  assert.equal(again.tracks.length, 7)
  assert.deepEqual(again.lists[1].tracks, ids)
  assert.deepEqual(again.remaining, ids.slice(1))
  assert.equal(original.tracks.length, 0)
})

test('live folder follows its source playlist and a second list receives only the chosen tracks', () => {
  const source = { folder: 'Jam', tracks: tracks.slice(0,6) }
  const initial = mergeTracks(newProfile('DJ'), source.tracks.slice(0,2), source.folder)
  const next = saveSelection(initial, [tracks[2].id], 'Set', source)
  assert.equal(next.lists[0].tracks.length, 6)
  assert.deepEqual(next.lists[1].tracks, [tracks[2].id])
  assert.equal(next.folderLists[0].list, initial.list)
})

test('only the initial launch may open new roots. Reload and profile switches use linked roots only', () => {
  assert.deepEqual(restoreSources(['Nas', 'Takes', 'Other'], ['Takes'], 0), ['Takes'])
  assert.deepEqual(restoreSources(['Nas', 'Takes', 'Other'], [], 2), ['Nas','Takes'])
  assert.deepEqual(restoreSources(['Nas', 'Takes', 'Other'], [], 0), [])
  assert.deepEqual(restoreSources(['Nas', 'Takes', 'Other'], ['Nas','Other'], 1), ['Nas','Other'])
})

test('playlist suggestions handle equivalent names and remain within the name limit', () => {
  const names = [{ id: '1', name: 'Café' }, { id: '2', name: 'x'.repeat(40) }]
  assert.equal(nameTaken(names, ' CAFE\u0301 '), true)
  assert.equal(nameTaken(names, 'Café', '1'), false)
  assert.equal(uniqueName(names, 'Café'), 'Café 2')
  assert.equal(uniqueName(names, 'x'.repeat(50)), 'x'.repeat(38) + ' 2')
})

test('routing future songs does not move old tracks or subscribe the selected list implicitly', () => {
  const base = mergeTracks(newProfile('DJ'), tracks.slice(0, 1), 'Jam')
  const list = saveSelection(base, [tracks[0].id], 'Second list')
  const routed = followFolder(list, 'Jam', list.list)
  assert.equal(routed.lists, list.lists)
  assert.deepEqual(routed.folderLists, [{ folder: 'Jam', list: list.list }])
  assert.equal(followFolder(routed, 'Unknown', list.list), routed)
  assert.equal(followFolder(routed, 'Jam', 'missing'), routed)
  const added = mergeTracks(routed, tracks.slice(0, 2), 'Jam')
  assert.equal(added.lists[0].tracks.length, 1)
  assert.equal(added.lists[1].tracks.length, 2)
  const detached = mergeTracks(followFolder(added, 'Jam', ''), tracks.slice(0, 3), 'Jam')
  assert.equal(detached.tracks.length, 3)
  assert.equal(detached.lists[1].tracks.length, 2)
})
