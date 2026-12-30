import test from 'node:test'
import assert from 'node:assert/strict'
import { scan, scanDropped, collect } from '../src/files.ts'
import { mergeTracks, newProfile, restoreProfile } from '../src/model.ts'

const song = name => ({ name, kind: 'file', isFile: true, file: resolve => resolve(new File([], name)) })
function directory(name, children) {
  return {
    name, kind: 'directory', isDirectory: true,
    async *values() { yield* children },
    createReader() {
      const remaining = [...children]
      return { readEntries: resolve => resolve(remaining.splice(0, 100)) }
    }
  }
}
const root = directory('Music', [
  song('root.mp3'),
  directory('Collection', [
    song('a.mp3'), directory('Album', [song('b.flac'), song('README.txt')])
  ])
])

test('new profiles and existing profiles default to recursive imports', () => {
  const p = newProfile('Listener')
  assert.equal(p.includeSubfolders, true)
  delete p.includeSubfolders
  assert.equal(restoreProfile(p).includeSubfolders, true)
  assert.equal(restoreProfile({ ...p, includeSubfolders: false }).includeSubfolders, false)
})

test('directory selection and Finder drop include all levels by default and respect opt-out', async () => {
  const expected = ['Music/Collection/a.mp3', 'Music/Collection/Album/b.flac', 'Music/root.mp3']
  for (const read of [scan, scanDropped]) {
    const result = await read(root)
    assert.deepEqual(result.tracks.map(t => t.path), expected)
    assert.equal(result.handles.size, 3)
    assert.deepEqual((await read(root, false)).tracks.map(t => t.path), ['Music/root.mp3'])
  }
  assert.deepEqual((await scan(root)).tracks, (await scanDropped(root)).tracks)
})

test('progress covers each folder once and cancellation prevents a partial import', async () => {
  for (const read of [scan, scanDropped]) {
    const events = []
    await read(root, true, (...args) => events.push(args))
    assert.deepEqual(events.at(-1).slice(0, 3), [3, 3, 3])
    assert.ok(events.some(([, , , path]) => path === 'Music/Collection/Album'))
    const controller = new AbortController()
    await assert.rejects(read(root, true, (done, tracks, total) => {
      if (total === 2) controller.abort()
    }, controller.signal), { name: 'AbortError' })
  }
})

test('dropped folders read every batch without opening audio data', async () => {
  const folder = directory('NAS', Array.from({ length: 231 }, (_, i) => song(i + '.mp3')))
  const result = await scanDropped(folder)
  assert.equal(result.tracks.length, 231)
  assert.equal(result.tracks[230].title, '230')
})

test('folder input uses the same depth and track identifiers as handle-based access', async () => {
  const files = (await scan(root)).tracks.map(t => ({
    name: t.path.split('/').pop(), webkitRelativePath: t.path, type: 'audio/mpeg'
  }))
  const full = collect([...files].reverse(), 'Music')
  const shallow = collect(files, 'Music', false)
  assert.deepEqual(full.map(item => item.track.path), files.map(file => file.webkitRelativePath))
  assert.equal(shallow.length, 1)
  assert.equal(shallow[0].track.id, (await scan(root, false)).tracks[0].id)
})

test('a shallow refresh cannot erase nested entries or tracks from another playlist', async () => {
  const p = mergeTracks(newProfile('Test'), (await scan(root)).tracks, 'Music')
  const updated = mergeTracks(p, (await scan(root, false)).tracks, 'Music', false)
  assert.deepEqual(updated.lists, p.lists)
  assert.equal(updated.tracks.length, 3)
})
test('an unreadable nested folder preserves old tracks and lets siblings refresh', async () => {
  const folder = directory('Music', [song('root.mp3'), directory('Collection', [song('a.mp3')])])
  const original = mergeTracks(newProfile('Listener'), (await scan(folder)).tracks, 'Music')
  const inaccessible = {
    name: 'Collection', kind: 'directory', isDirectory: true,
    async *values() { throw new Error('Unavailable') },
    createReader() { return { readEntries: (_, reject) => reject(new Error('Unavailable')) } }
  }
  const partial = directory('Music', [inaccessible, song('root.mp3'), song('new.mp3')])
  for (const read of [scan, scanDropped]) {
    const result = await read(partial)
    assert.equal(result.skipped, 1)
    assert.deepEqual(result.tracks.map(t => t.title), ['new', 'root'])
    const merged = mergeTracks(original, result.tracks, 'Music', true, !!result.skipped)
    assert.deepEqual(merged.tracks.map(t => t.title), ['a', 'root', 'new'])
    await assert.rejects(read(inaccessible), /Unavailable/)
  }
})

test('a refresh retains discovered tags and removes deleted tracks from favorites and the queue', async () => {
  const tracks = (await scan(root)).tracks
  const p = mergeTracks(newProfile('Listener'), tracks, 'Music')
  p.tracks[0] = { ...p.tracks[0], artist: 'Artist', title: 'Song', duration: 123 }
  p.favorites = [tracks[0].id, tracks[1].id]
  p.current = tracks[1].id
  p.remaining = [tracks[2].id]
  p.requests = [tracks[0].id]
  const updated = mergeTracks(p, [tracks[0]], 'Music')
  assert.equal(updated.tracks[0].title, 'Song')
  assert.equal(updated.tracks[0].duration, 123)
  assert.deepEqual(updated.favorites, [tracks[0].id])
  assert.deepEqual(updated.requests, [tracks[0].id])
  assert.deepEqual(updated.remaining, [])
  assert.equal(updated.current, undefined)
})
test('system folders are ignored and filenames are displayed without underscores', async () => {
  const folder = directory('Music', [
    directory('$RECYCLE.BIN', [song('old.mp3')]),
    directory('.hidden', [song('ignore.mp3')]),
    song('New_Track.mp3')
  ])
  for (const read of [scan, scanDropped]) {
    const result = await read(folder)
    assert.deepEqual(result.tracks.map(t => t.title), ['New Track'])
    assert.equal(result.tracks[0].path, 'Music/New_Track.mp3')
  }
})
