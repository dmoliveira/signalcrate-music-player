import test from 'node:test'
import assert from 'node:assert/strict'
import { readPrefix } from '../src/metadata.ts'
import { newProfile, restoreProfile } from '../src/model.ts'

test('previous cache choices are kept and network reads default to balanced', () => {
  const old = { ...newProfile('Listener'), cacheMiB: 32, clearOnChange: false }
  delete old.networkBlocks
  assert.equal(restoreProfile(old).networkBlocks, 4)
  assert.equal(restoreProfile(old).cacheMiB, 32)
  assert.equal(restoreProfile(old).clearOnChange, false)
  for (const networkBlocks of [1, 4, 8]) {
    assert.equal(restoreProfile({ ...old, networkBlocks }).networkBlocks, networkBlocks)
  }
  assert.equal(restoreProfile({ ...old, networkBlocks: 12 }).networkBlocks, 4)
})

const signal = new AbortController().signal
test('small MP3 tags need only 16 KiB and a larger ID3v2 tag reads just its remaining prefix', async () => {
  const data = new Uint8Array(3000000)
  data.set([73, 68, 51, 4, 0, 0, 0, 0, 1, 0])
  const ranges = []
  const file = { slice(start, end) {
    ranges.push([start, end])
    return new Blob([data.slice(start, end)])
  } }
  assert.equal((await readPrefix(file, 'short.mp3', signal)).length, 16384)
  data.set([0, 4, 0, 0], 6)
  const amount = 65536 + 10 + 4096
  assert.equal((await readPrefix(file, 'cover.MP3', signal)).length, amount)
  assert.deepEqual(ranges, [[0, 16384], [0, 16384], [16384, amount]])
  data.set([1, 0, 0, 0], 6)
  assert.equal((await readPrefix(file, 'large.mp3', signal)).length, 2 * 1024 * 1024)
  data.set([255, 255, 255, 255], 6)
  assert.equal((await readPrefix(file, 'bad.mp3', signal)).length, 16384)
})

test('FLAC artwork ends at the last declared metadata block', async () => {
  const data = new Uint8Array(400000)
  data.set([102, 76, 97, 67, 0, 0, 0, 34])
  data.set([134, 1, 0, 0], 42)
  const prefix = await readPrefix(new Blob([data]), 'art.flac', signal)
  assert.equal(prefix.length, 46 + 65536)
  assert.deepEqual(prefix, data.slice(0, prefix.length))
})

test('a tag probe respects cancellation and never consumes a full-body response', async t => {
  const abort = new AbortController()
  abort.abort()
  let cancelled = false
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(options.headers.Range, 'bytes=0-16383')
    return new Response(new ReadableStream({ cancel() { cancelled = true } }))
  })
  await assert.rejects(readPrefix('https://example.test', 'file.mp3', abort.signal), { name: 'AbortError' })
  assert.equal(await readPrefix('https://example.test', 'file.mp3', signal), null)
  assert.ok(cancelled)
})
