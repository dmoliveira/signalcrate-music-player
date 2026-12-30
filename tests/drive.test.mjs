import test from 'node:test'
import assert from 'node:assert/strict'
import { driveRoot, folderMime, getDriveFolder, listDrive, parseFolderLink, scanDrive } from '../src/drive.ts'
import { saveSelection } from '../src/catalog.ts'
import { mergeTracks, newProfile } from '../src/model.ts'
import { exportProfile, importProfile } from '../src/backup.ts'
import { driveAudio } from '../public/mounted-audio.js'
import { AudioCache, streamResponse } from '../public/stream-cache.js'

const account = { accessToken: 'fixture-only', expiresAt: Date.now() + 3600000 }
const folder = (id, name) => ({ id, name, mimeType: folderMime })
const track = (id, name) => ({ id, name, mimeType: 'audio/flac', size: '1024', version: '2' })
const root = folder('collection', 'Mixes')
const scan = (recursive = true, signal = new AbortController().signal) =>
  scanDrive(account, root, driveRoot(newProfile('Demo'), root), recursive, signal, () => {})

test('Drive folder links accept resource keys and reject unrelated hosts and files', () => {
  assert.deepEqual(parseFolderLink('https://drive.google.com/drive/u/0/folders/music_2?resourcekey=0-key'),
    { id: 'music_2', resourceKey: '0-key' })
  for (const path of ['https://drive.google.com.attacker.example/drive/folders/a',
    'https://drive.google.com/file/d/file', 'https://drive.google.com/drive/folders/a%2Fb',
    'https://drive.google.com/drive/folders/a?resourcekey=bad%0D%0A']) assert.equal(parseFolderLink(path), undefined)
})

test('Drive scans paginate, follow nested folders once, preserve duplicate filenames and never fetch audio', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url.origin, 'https://www.googleapis.com')
    assert.equal(opts.headers.Authorization, 'Bearer fixture-only')
    assert.equal(opts.credentials, 'omit')
    assert.equal(url.searchParams.has('alt'), false)
    const q = url.searchParams.get('q')
    calls.push(q)
    assert.match(q, /trashed = false/)
    if (q.includes('collection')) {
      if (!url.searchParams.get('pageToken')) return Response.json({
        files: [folder('sub', 'EP'), track('a', 'intro.flac')], nextPageToken: 'second'
      })
      return Response.json({ files: [track('b', 'intro.flac'), { ...track('c', 'skip.mp3'), capabilities: { canDownload: false } }] })
    }
    if (q.includes('sub')) return Response.json({ files: [folder('sub', 'EP'), folder('deep', 'Disc 2')] })
    return Response.json({ files: [track('d', 'hidden.flac'), { id: 'e', name: 'notes.txt' }] })
  })
  const preview = await scan()
  assert.equal(calls.length, 4)
  assert.equal(preview.skipped, 1)
  assert.equal(preview.tracks.length, 3)
  assert.equal(new Set(preview.tracks.map(t => t.path)).size, 3)
  assert.ok(preview.tracks.some(t => t.path.endsWith('EP/Disc 2/hidden.flac')))
  const shallow = await scan(false)
  assert.equal(shallow.tracks.length, 2)
  assert.equal(calls.length, 6)
  const p = saveSelection(newProfile('Demo'), [preview.tracks[0].id], 'A list', preview)
  const json = exportProfile(p)
  assert.doesNotMatch(json, /fixture-only|Authorization|resourceKey/)
  const copy = importProfile(json)
  assert.deepEqual(copy.driveFolders, p.driveFolders)
  assert.deepEqual(copy.tracks, p.tracks)
  assert.deepEqual(copy.lists[1].tracks, p.lists[1].tracks)
  const renamed = { ...preview.tracks[0], path: preview.folder + '/changed.flac' }
  const updated = mergeTracks(copy, [renamed], preview.folder, true, true)
  assert.equal(updated.tracks.find(t => t.id === renamed.id).path, renamed.path)
})

test('shared drives and protected links send the right query and resource key', async t => {
  const signal = new AbortController().signal
  const link = { id: 'keyed', resourceKey: '0-key' }
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    requests.push(url)
    if (url.pathname.endsWith('drives')) return Response.json({ drives: [{ id: 'band', name: 'Band' }] })
    if (url.pathname.endsWith('keyed')) {
      assert.equal(opts.headers['X-Goog-Drive-Resource-Keys'], 'keyed/0-key')
      return Response.json(folder('keyed', 'Demo'))
    }
    return Response.json({ files: [] })
  })
  const [band] = await listDrive(account, { id: 'drives', name: 'Shared drives' }, signal, true)
  await listDrive(account, band, signal, true)
  assert.equal(requests[1].searchParams.get('corpora'), 'drive')
  assert.equal(requests[1].searchParams.get('driveId'), 'band')
  assert.equal(requests[1].searchParams.get('includeItemsFromAllDrives'), 'true')
  assert.equal((await getDriveFolder(account, link, signal)).resourceKey, '0-key')
  await listDrive(account, { id: 'shared', name: 'Shared with me' }, signal, true)
  assert.match(requests[3].searchParams.get('q'), /sharedWithMe/)
})

test('aborted and expired scans cannot commit a partial library', async t => {
  const request = new AbortController()
  t.mock.method(globalThis, 'fetch', async () => {
    request.abort()
    return Response.json({ files: [track('a', 'song.mp3')] })
  })
  await assert.rejects(scan(true, request.signal), { name: 'AbortError' })
  await assert.rejects(listDrive({ ...account, expiresAt: 0 }, root, new AbortController().signal), { expired: true })
})

test('Drive playback requests bounded ranges with a header and rejects unsupported responses', async t => {
  const file = driveAudio({ ...track('item', 't.flac'), size: 1024, type: 'audio/flac', accessToken: account.accessToken })
  const reads = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, 'https://www.googleapis.com/drive/v3/files/item?alt=media&supportsAllDrives=true')
    assert.equal(options.headers.Authorization, 'Bearer fixture-only')
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    reads.push(options.headers.Range)
    return new Response(new Uint8Array(1024), { status: reads.length === 1 ? 206 : 200,
      headers: { 'Content-Range': 'bytes 0-1023/1024' } })
  })
  const cache = new AudioCache(1024)
  const request = new Request('https://example.test/stream', { headers: { Range: 'bytes=10-37' } })
  const stream = () => streamResponse(request, file, cache, 'item', () => true)
  assert.equal((await stream().arrayBuffer()).byteLength, 28)
  assert.equal((await stream().arrayBuffer()).byteLength, 28)
  assert.deepEqual(reads, ['bytes=0-1023'])
  cache.clear()
  await assert.rejects(stream().arrayBuffer(), /changed/)
  assert.throws(() => driveAudio({ id: '../other' }))
})
