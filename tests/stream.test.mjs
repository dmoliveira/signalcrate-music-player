import assert from 'node:assert/strict'
import test from 'node:test'
import { AudioCache, blockSize, byteRange, localAudio, streamResponse } from '../public/stream-cache.js'
import { restoreProfile, newProfile } from '../src/model.ts'

test('profile settings migrate without losing music or preferences', () => {
  const old = newProfile('Listener')
  delete old.cacheMiB
  delete old.clearOnChange
  old.skin = 'Silver'
  const migrated = restoreProfile(old)
  assert.equal(migrated.clearOnChange, true)
  assert.equal(migrated.cacheMiB, 8)
  assert.equal(migrated.skin, 'Silver')
  assert.equal(restoreProfile({ ...old, cacheMiB: 0, clearOnChange: false }).cacheMiB, 0)
})

test('range requests cover seek, suffix, open-ended and invalid ranges', () => {
  assert.deepEqual(byteRange('bytes=2-4', 10), { start: 2, end: 5 })
  assert.deepEqual(byteRange('bytes=-2', 10), { start: 8, end: 10 })
  assert.deepEqual(byteRange('bytes=2-', 10), { start: 2, end: 10 })
  assert.equal(byteRange('bytes=10-20', 10), null)
  assert.equal(byteRange('bytes=3-2', 10), null)
  assert.equal(byteRange('bytes=1-2,3-5', 10), null)
})

test('a seek reads only intersecting chunks and reuses them while cached', async () => {
  const bytes = Uint8Array.from({ length: 5 * blockSize }, (_, i) => i % 251)
  const data = new Blob([bytes], { type: 'audio/mpeg' })
  const reads = []
  const file = { size: data.size, type: data.type, slice(start, end) {
    reads.push([start, end])
    return data.slice(start, end)
  }}
  const cache = new AudioCache(2 * blockSize)
  const request = new Request('https://example.test/stream', {
    headers: { Range: 'bytes=' + (blockSize - 2) + '-' + (blockSize + 3) }
  })
  const get = () => streamResponse(request, file, cache, 'song', () => true)
  const result = get()
  assert.equal(result.status, 206)
  assert.equal(result.headers.get('Content-Length'), '6')
  assert.equal(result.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(new Uint8Array(await result.arrayBuffer()), bytes.slice(blockSize - 2, blockSize + 4))
  await get().arrayBuffer()
  assert.deepEqual(reads, [[0, blockSize], [blockSize, 2 * blockSize]])
  assert.equal(cache.bytes, 2 * blockSize)
  cache.resize(blockSize)
  assert.equal(cache.bytes, blockSize)
  cache.resize(0)
  await get().arrayBuffer()
  assert.equal(cache.bytes, 0)
})

test('clear and track changes prevent pending reads from repopulating the cache', async () => {
  const file = new Blob([new Uint8Array(blockSize)])
  const cache = new AudioCache(blockSize)
  const pending = cache.read(file, 'a', 0, blockSize, () => true)
  cache.clear()
  await pending
  assert.equal(cache.bytes, 0)
  await cache.read(file, 'b', 0, blockSize, () => false)
  assert.equal(cache.bytes, 0)
})

test('retained chunks never exceed the configured maximum across tracks', async () => {
  const data = new Blob([new Uint8Array(3 * blockSize)])
  const cache = new AudioCache(2 * blockSize)
  for (const id of ['one', 'two', 'three']) {
    const response = streamResponse(new Request('https://example.test/stream'), data, cache, id, () => true)
    assert.equal(response.status, 200)
    assert.equal((await response.arrayBuffer()).byteLength, data.size)
    assert.equal(cache.bytes, 2 * blockSize)
    assert.ok([...cache.blocks.keys()].every(key => key.startsWith(id)))
  }
  cache.clear()
  assert.equal(cache.bytes, 0)
})
test('concurrent playback and tag requests share the same in-flight block', async () => {
  const data = new Blob([new Uint8Array(blockSize)])
  const cache = new AudioCache(blockSize)
  let reads = 0
  const file = { slice(start, end) {
    reads++
    return data.slice(start, end)
  }}
  const read = () => cache.read(file, 'shared', 0, blockSize, () => true)
  await Promise.all([read(), read()])
  assert.equal(reads, 1)
  assert.equal(cache.bytes, blockSize)
})

test('the launcher cache accepts only local music ranges, and rejects a changed file', async t => {
  const path = '/local/' + crypto.randomUUID() + '/' + crypto.randomUUID()
  const origin = 'http://127.0.0.1:4187'
  const headers = { 'Content-Length': '16', 'Content-Type': 'audio/mpeg', 'Last-Modified': 'Mon, 12 Oct 2026 12:00:00 GMT' }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, origin + path)
    if (options.method === 'HEAD') return new Response(null, { headers })
    assert.equal(options.headers.Range, 'bytes=2-4')
    return new Response(new Uint8Array(3), { status: 206, headers: { ...headers, 'Content-Range': 'bytes 2-4/16' } })
  })
  await assert.rejects(localAudio('https://example.test' + path, origin), /Invalid local stream/)
  await assert.rejects(localAudio('/library', origin), /Invalid local stream/)
  const file = await localAudio(path, origin)
  assert.equal((await file.slice(2, 5).arrayBuffer()).byteLength, 3)
  headers['Last-Modified'] = 'Thu, 15 Oct 2026 12:00:00 GMT'
  await assert.rejects(file.slice(2, 5).arrayBuffer(), /changed/)
})
