import assert from 'node:assert/strict'
import test from 'node:test'
import { octaveBins, octavePeaks, spectralHistory } from '../src/spectrum.ts'

test('the 1 kHz light follows the correct analyser bins at different device rates', () => {
  for (const rate of [22050, 44100, 48000, 96000]) {
    const bins = octaveBins(rate, 2048)
    const spectrum = new Uint8Array(1024)
    const levels = new Float32Array(10)
    spectrum[Math.round(1000 * 2048 / rate)] = 255
    octavePeaks(spectrum, bins, levels, .1)
    assert.deepEqual([...levels], [0,0,0,0,0,1,0,0,0,0])
    spectrum.fill(0)
    octavePeaks(spectrum, bins, levels, .25)
    assert.ok(Math.abs(levels[5] - 1 / Math.E) < 1e-6)
  }
})

test('cascade retains a bounded history, copies readings and clears after a long gap', () => {
  const values = new Float32Array([1, 0])
  const history = spectralHistory(3, 2, 50)
  assert.equal(history.push(10, values), 0)
  values[0] = .5
  assert.equal(history.row(0)[0], 1)
  assert.equal(history.push(35, values), .5)
  history.push(60, new Float32Array([0, 1]))
  assert.deepEqual([...history.row(1)], [.5, 0])
  history.push(110, values)
  history.push(160, values)
  assert.deepEqual([...history.row(2)], [0, 1])
  history.push(3000, values)
  assert.deepEqual([...history.row(2)], [0, 0])
})
