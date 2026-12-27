import assert from 'node:assert/strict'
import test from 'node:test'
import { markRegion, watchRegion } from '../src/section.ts'

test('mark a bounded loop with at least half a second between the points', () => {
  assert.equal(markRegion(undefined, 'B', 2, 5), undefined)
  assert.equal(markRegion(undefined, 'A', 4.6, 5), undefined)
  const a = markRegion(undefined, 'A', 1.25, 5)
  for (const pos of [-1, NaN, Infinity, 1.25, 1.7499, 5.01]) assert.equal(markRegion(a, 'B', pos, 5), a)
  const loop = markRegion(a, 'B', 1.75, 5)
  assert.deepEqual(loop, { start: 1.25, end: 1.75 })
  assert.deepEqual(markRegion(loop, 'B', 5, 5), { start: 1.25, end: 5 })
  assert.deepEqual(markRegion(loop, 'A', 3, 5), { start: 3 })
})

test('one timer follows the playback rate, suspends on stalls and cannot seek a replacement track', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const audio = Object.assign(new EventTarget(), {
    currentTime: 1, readyState: 4, playbackRate: 1, paused: false, seeking: false, ended: false, src: 'track-a'
  })
  const fire = name => audio.dispatchEvent(new Event(name))
  const clear = watchRegion(audio, 1, 4)
  audio.playbackRate = 2
  fire('ratechange')
  audio.currentTime = 4
  t.mock.timers.tick(1499)
  assert.equal(audio.currentTime, 4)
  t.mock.timers.tick(1)
  assert.equal(audio.currentTime, 1)
  for (const event of ['pause', 'waiting', 'emptied', 'seeking', 'ended']) {
    audio.currentTime = 2
    fire('playing')
    fire(event)
    audio.currentTime = 4
    t.mock.timers.tick(3000)
    assert.equal(audio.currentTime, 4)
  }
  fire('timeupdate')
  assert.equal(audio.currentTime, 1)
  fire('seeked')
  audio.src = 'track-b'
  audio.currentTime = 4
  t.mock.timers.tick(3000)
  assert.equal(audio.currentTime, 4)
  audio.src = 'track-a'
  clear()
  fire('timeupdate')
  assert.equal(audio.currentTime, 4)
})
