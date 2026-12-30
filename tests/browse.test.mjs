import assert from 'node:assert/strict'
import test from 'node:test'
import { filterByName, foldersFor, pickTracks, playlistsFor, recentIds } from '../src/browse.ts'
import { mergeTracks, newProfile, restoreProfile } from '../src/model.ts'
import { nextTrack, previousTrack, selectTrack, sourceOrder } from '../src/queue.ts'
import { readManifest } from '../src/manifest.ts'

const tracks = ['A/Summer 10/One', 'B/Summer 2/Two', 'A/Summer 2/Three', 'B/Summer 2/Four'].map((path, n) => ({
  id: String(n), path: 'Music/' + path + '.mp3', title: path.split('/').at(-1), folder: 'Music', source: 'Music'
}))

test('folder cards use the full parent path, numeric order and one separate group for loose files', () => {
  const folders = foldersFor([...tracks, { id: '4', title: 'Five', path: 'Five.wav', source: 'Local files' }])
  assert.deepEqual(folders.map(item => item.title), ['Local files', 'Summer 2', 'Summer 2', 'Summer 10'])
  assert.deepEqual(folders.map(item => item.ids), [['4'], ['2'], ['1', '3'], ['0']])
  assert.equal(new Set(folders.map(f => f.key)).size, 4)
  assert.deepEqual(filterByName(folders, 'sumer 2 B').map(item => item.path), ['Music/B/Summer 2'])
  assert.equal(filterByName(folders, '   '), folders)
})

test('playlist cards preserve sequence and skip empty lists while search tolerates accents', () => {
  const cards = playlistsFor([{ name: 'Empty', id: 'e', tracks: [] }, { name: 'Café', id: 'c', tracks: ['3', '0'] }])
  assert.equal(cards.length, 1)
  assert.deepEqual(filterByName(cards, 'cafe')[0].ids, ['3', '0'])
  assert.equal(filterByName(tracks, 'three')[0].id, '2')
})

test('recent tracks are unique, most recent first, and fresh picks only draw connected, unplayed IDs', () => {
  const history = ['0', '1', '0', '3']
  const recent = recentIds('1', history)
  assert.deepEqual(recent, ['1', '3', '0'])
  assert.deepEqual(history, ['0', '1', '0', '3'])
  const online = new Set(['0', '1', '2'])
  assert.deepEqual(pickTracks(online, recent), ['2'])
  assert.deepEqual(pickTracks(online, [...recent, '2']), [])
  const many = new Set(Array.from({ length: 5000 }, (_, i) => String(i)))
  const picks = pickTracks(many, recent, () => .45)
  assert.equal(picks.length, 25)
  assert.equal(new Set(picks).size, 25)
  assert.ok(picks.every(id => many.has(id) && !recent.includes(id)))
  assert.equal(many.size, 5000)
})

test('a named mix survives resume, navigation and refresh, then releases its scope on a new selection', () => {
  const p = mergeTracks(newProfile('Music'), tracks, 'Music')
  const mix = restoreProfile(selectTrack(p, '3', 'library', undefined, ['3', '0', '1'], 'Fresh picks'))
  assert.equal(mix.playingMix, 'Fresh picks')
  const next = nextTrack(mix, new Set(['0', '1']))
  assert.equal(next.current, '0')
  assert.equal(previousTrack(next).playingMix, 'Fresh picks')
  const updated = mergeTracks(next, tracks.slice(0, 3), 'Music')
  assert.deepEqual(sourceOrder(updated), ['0', '1'])
  assert.equal(updated.playingMix, 'Fresh picks')
  assert.equal(selectTrack(updated, '0', p.list).playingMix, undefined)
  assert.equal(selectTrack(updated, '0', 'library', undefined, ['0']).playingMix, undefined)
  assert.equal(mergeTracks(updated, tracks.slice(1), 'Music').playingMix, undefined)
})

const manifest = { folder: 'Music', items: [{ name: 'Água/光.wav', url: '/song' }], skipped: 0 }
function progressResponse(data) {
  const bytes = new TextEncoder().encode(data)
  return new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    }
  }), { headers: { 'Content-Type': 'application/x-ndjson' } })
}

test('scan progress and UTF-8 folder names survive arbitrary network boundaries', async () => {
  const log = []
  const stream = progressResponse('{"folders":1,"tracks":0}\n{"folders":2,"tracks":1}\n' + JSON.stringify(manifest) + '\n')
  assert.deepEqual(await readManifest(stream, (...counts) => log.push(counts)), manifest)
  assert.deepEqual(log, [[1, 0], [2, 1]])
  const extended = progressResponse('{"folders":1,"tracks":4,"total":3,"path":"Music/日本"}\n' + JSON.stringify(manifest) + '\n')
  await readManifest(extended, (...counts) => log.push(counts))
  assert.deepEqual(log.at(-1), [1, 4, 3, 'Music/日本'])
  const cached = { ...manifest, reused: true }
  assert.deepEqual(await readManifest(Response.json(cached), () => assert.fail()), cached)
})

test('a truncated scan cannot be mistaken for a complete empty library', async () => {
  await assert.rejects(readManifest(progressResponse('{"folders":2,"tracks":1}\n{"items":['), () => {}), /interrupted/)
  await assert.rejects(readManifest(progressResponse('{}\n'), () => {}), /Invalid scan progress/)
})
