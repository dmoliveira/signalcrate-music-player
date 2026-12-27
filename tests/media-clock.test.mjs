import test from 'node:test'
import assert from 'node:assert/strict'
import { watchMediaClock } from '../src/mediaClock.ts'

function transport(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let position = 42
  const attempts = []
  const notices = []
  const audio = Object.assign(new EventTarget(), {
    src: 'test', readyState: 4, paused: false, seeking: false, ended: false, error: null,
    pause() { this.paused = true },
    async play() {
      assert.equal(this.paused, true)
      this.paused = false
      attempts.push(position)
      this.dispatchEvent(new Event('pause'))
      this.dispatchEvent(new Event('playing'))
    }
  })
  Object.defineProperty(audio, 'currentTime', { get: () => position })
  const close = watchMediaClock(audio, value => notices.push(value))
  const advance = delta => { position += delta; audio.dispatchEvent(new Event('timeupdate')) }
  return { audio, attempts, notices, advance, close }
}

test('a frozen buffered clock gets one transport restart and a manual retry if it still cannot move', t => {
  const { attempts, notices, close, advance } = transport(t)
  t.mock.timers.tick(2300)
  assert.deepEqual(attempts, [42])
  assert.deepEqual(notices, [])
  t.mock.timers.tick(3000)
  t.mock.timers.tick(60000)
  assert.deepEqual(attempts, [42])
  assert.deepEqual(notices, [true])
  advance(.25)
  assert.deepEqual(notices, [true, false])
  close()
  t.mock.timers.tick(60000)
  assert.equal(attempts.length, 1)
})

test('watching a healthy clock does not seek or interrupt playback', t => {
  const { audio, attempts, notices, advance, close } = transport(t)
  for (let i = 0; i < 10; i++) {
    t.mock.timers.tick(1000)
    advance(1)
  }
  audio.paused = true
  audio.dispatchEvent(new Event('pause'))
  t.mock.timers.tick(10000)
  assert.deepEqual(attempts, [])
  assert.deepEqual(notices, [])
  close()
})

test('a slow share, active seek, ended file or pause cannot trigger a decoder retry', t => {
  const { audio, attempts, notices, close } = transport(t)
  for (const state of [{ paused: true }, { ended: true }, { error: new Error('lost share') }, { src: '' }]) {
    Object.assign(audio, { src: 'a', paused: false, error: null, ended: false }, state)
    audio.dispatchEvent(new Event('timeupdate'))
    t.mock.timers.tick(4000)
  }
  assert.deepEqual(notices, [])
  Object.assign(audio, { src: 'b', readyState: 1 })
  audio.dispatchEvent(new Event('playing'))
  t.mock.timers.tick(4000)
  assert.deepEqual(notices, [true])
  audio.dispatchEvent(new Event('emptied'))
  Object.assign(audio, { readyState: 4, seeking: true })
  audio.dispatchEvent(new Event('playing'))
  t.mock.timers.tick(4000)
  assert.deepEqual(notices, [true, true])
  assert.deepEqual(attempts, [])
  close()
})
