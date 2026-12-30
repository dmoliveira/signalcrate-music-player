import assert from 'node:assert/strict'
import test from 'node:test'
import { AudioCache, blockSize, localAudio, streamResponse } from '../public/stream-cache.js'

const origin = 'http://127.0.0.1:4187'
const path = '/local/' + crypto.randomUUID() + '/' + crypto.randomUUID()
const bytes = new Uint8Array(12 * blockSize + 37)
for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251
const metadata = { 'Content-Length': String(bytes.length), 'Content-Type': 'audio/mpeg', ETag: '"v1"' }
const request = (start, end) => new Request(origin + '/test', { headers: { Range: 'bytes=' + start + '-' + (end - 1) } })
const play = (file, cache, start, end, id = 'A', active = () => true) =>
  streamResponse(request(start, end), file, cache, id, active)
function block(start, end, data = bytes.slice(start, end), tag = '"v1"') {
  return new Response(data, { status: 206, headers: {
    ETag: tag, 'Content-Range': 'bytes ' + start + '-' + (end - 1) + '/' + bytes.length
  } })
}
function mock(t, respond = (start, end) => block(start, end)) {
  const reads = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, origin + path)
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    if (options.method === 'HEAD') return new Response(null, { headers: metadata })
    const [start, last] = options.headers.Range.slice(6).split('-').map(Number)
    reads.push([start, last + 1])
    return respond(start, last + 1, reads.length, options.signal)
  })
  return reads
}

test('a balanced read combines four adjacent blocks and leaves a short final block intact', async t => {
  const reads = mock(t)
  const file = await localAudio(path, origin)
  const cache = new AudioCache(8 * blockSize)
  const data = await play(file, cache, 11, bytes.length).arrayBuffer()
  assert.deepEqual(new Uint8Array(data), bytes.slice(11))
  assert.deepEqual(reads, [[0, 4 * blockSize], [4 * blockSize, 8 * blockSize],
    [8 * blockSize, 12 * blockSize], [12 * blockSize, bytes.length]])
  assert.equal(cache.bytes, 7 * blockSize + 37)
  assert.equal(cache.pending.size, 0)
  assert.equal(cache.jobs.size, 0)
  assert.equal(cache.summary('A').current, cache.bytes)
})

test('small probes, explicit one-block reads and cache off avoid speculative requests', async t => {
  const reads = mock(t)
  const file = await localAudio(path, origin)
  const cache = new AudioCache(8 * blockSize)
  const tiny = await play(file, cache, blockSize + 2, blockSize + 3).arrayBuffer()
  assert.equal(tiny.byteLength, 1)
  assert.deepEqual(reads, [[blockSize, 2 * blockSize]])
  cache.resize(8 * blockSize, 1)
  await play(file, cache, 0, 4 * blockSize).arrayBuffer()
  assert.equal(reads.length, 4)
  cache.resize(0, 8)
  await play(file, cache, 0, 4 * blockSize).arrayBuffer()
  assert.equal(reads.length, 8)
  assert.equal(cache.bytes, 0)
})

test('a pending batch releases early blocks and shares later ones with overlapping consumers', async t => {
  let finish
  const reads = mock(t, (start, end) => block(start, end, new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(start, start + 23))
      controller.enqueue(bytes.slice(start + 23, blockSize))
      finish = () => { controller.enqueue(bytes.slice(blockSize, end)); controller.close() }
    }
  })))
  const file = await localAudio(path, origin)
  const cache = new AudioCache(8 * blockSize)
  const reader = play(file, cache, 0, 4 * blockSize).body.getReader()
  assert.equal((await reader.read()).value.length, blockSize)
  const transfer = cache.summary('A').transfer
  assert.equal(transfer.done, blockSize)
  assert.equal(transfer.total, 4 * blockSize)
  assert.equal(cache.summary('B').transfer, undefined)
  const overlapping = play(file, cache, 2 * blockSize, 2 * blockSize + 300).arrayBuffer()
  assert.equal(reads.length, 1)
  finish()
  assert.deepEqual(new Uint8Array(await overlapping), bytes.slice(2 * blockSize, 2 * blockSize + 300))
  await reader.cancel()
  assert.equal(reads.length, 1)
  assert.equal(cache.summary('A').pending, 0)
  assert.equal(cache.summary('A').transfer, undefined)
})

test('a broken range retries from the first unfinished block, without duplication', async t => {
  const reads = mock(t, (start, end, n) => block(start, end, bytes.slice(start, n === 1 ? blockSize + 6 : end)))
  let retries = 0
  const file = await localAudio(path, origin, { retrying: () => retries++ })
  const cache = new AudioCache(4 * blockSize)
  const end = 4 * blockSize
  assert.deepEqual(new Uint8Array(await play(file, cache, 0, end).arrayBuffer()), bytes.slice(0, end))
  assert.deepEqual(reads, [[0, end], [blockSize, end]])
  assert.equal(retries, 1)
  assert.equal(cache.bytes, end)
})

test('a stalled mounted read is aborted and retried once', async t => {
  const reads = mock(t, (start, end, n, signal) => n === 1
    ? new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    : block(start, end))
  const file = await localAudio(path, origin, { timeouts: [15, 5000] })
  const result = await file.slice(0, 16).arrayBuffer()
  assert.deepEqual(new Uint8Array(result), bytes.slice(0, 16))
  assert.equal(reads.length, 2)
})

test('a failed or replaced file is never inserted, retries stop at the budget', async t => {
  const reads = mock(t, (start, end, n) => n < 3 ? new Response(null, { status: 503 })
    : block(start, end, bytes.slice(start, end), '"v2"'))
  const file = await localAudio(path, origin)
  const cache = new AudioCache(4 * blockSize)
  await assert.rejects(play(file, cache, 0, blockSize).arrayBuffer(), /unavailable/)
  assert.equal(reads.length, 2)
  await assert.rejects(play(file, cache, 0, blockSize).arrayBuffer(), /changed/)
  assert.equal(reads.length, 3)
  assert.equal(cache.pending.size, 0)
  assert.equal(cache.bytes, 0)
})

test('switching tracks cancels unused requests without retrying or retaining their blocks', async t => {
  let abort
  const reads = mock(t, (start, end, n, signal) => new Promise((_, reject) => {
    abort = signal
    signal.addEventListener('abort', () => reject(signal.reason))
  }))
  const cache = new AudioCache(8 * blockSize)
  const file = await localAudio(path, origin)
  let active = true
  const pending = play(file, cache, 0, 4 * blockSize, 'A', () => active).arrayBuffer()
  await new Promise(resolve => setImmediate(resolve))
  active = false
  cache.abortUnused()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(abort.aborted)
  assert.equal(reads.length, 1)
  assert.equal(cache.bytes, 0)
  assert.equal(cache.pending.size, 0)
})

test('retained tracks can be evicted selectively, with accurate totals and least-recently-used order', async () => {
  const file = new Blob([bytes])
  const cache = new AudioCache(3 * blockSize)
  const get = id => play(file, cache, 0, blockSize, id).arrayBuffer()
  for (const id of ['A', 'B', 'A', 'C', 'D']) await get(id)
  assert.deepEqual(cache.summary('D').recent, [['C', blockSize], ['A', blockSize]])
  assert.equal(cache.summary('D').hits, 1)
  cache.removeWhere(block => block.track === 'C')
  assert.equal(cache.summary('D').earlier, 1)
  cache.removeWhere(block => block.track !== 'D')
  assert.equal(cache.bytes, blockSize)
  await get('D')
  assert.equal(cache.summary('D').hits, 2)
  assert.equal(cache.summary('D').current, cache.bytes)
  cache.resize(-1)
  assert.equal(cache.bytes, 0)
})

test('matched 8 MiB streams reduce mounted GETs while preserving bytes, the cap and replay', async t => {
  const size = 8 * 1024 * 1024
  const limit = 2 * 1024 * 1024
  const payload = new Uint8Array(size)
  for (let i = 0; i < size; i++) payload[i] = i % 251
  let calls = 0, volume = 0
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    if (options.method === 'HEAD') return new Response(null, {
      headers: { ...metadata, 'Content-Length': String(size) }
    })
    const [a, b] = options.headers.Range.slice(6).split('-').map(Number)
    calls++
    volume += b - a + 1
    return new Response(payload.subarray(a, b + 1), { status: 206, headers: {
      ETag: metadata.ETag, 'Content-Range': 'bytes ' + a + '-' + b + '/' + size
    } })
  })
  for (const [batch, expected] of [[1, 64], [4, 16], [8, 8]]) {
    calls = volume = 0
    let peak = 0
    const cache = new AudioCache(limit, n => { peak = Math.max(peak, n) })
    cache.resize(limit, batch)
    const file = await localAudio(path, origin)
    const all = await play(file, cache, 0, size).arrayBuffer()
    assert.deepEqual(new Uint8Array(all), payload)
    assert.equal(calls, expected)
    const replay = await play(file, cache, size - blockSize, size).arrayBuffer()
    assert.deepEqual(new Uint8Array(replay), payload.subarray(size - blockSize))
    assert.equal(calls, expected)
    assert.equal(volume, size)
    assert.equal(peak, limit)
  }
})
