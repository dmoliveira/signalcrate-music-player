import test from 'node:test'
import assert from 'node:assert/strict'
import { finishes, newProfile, nextVisual, restoreProfile, visuals } from '../src/model.ts'
import { fillImpulse, impact, impulseLength, spaceLevels, spaces } from '../src/acoustics.ts'

test('upgrading keeps classic surfaces, ribbon preferences and dry audio', () => {
  const p = newProfile('Desk')
  assert.equal(p.finish, 'Glass')
  assert.equal(p.ambience || p.taps, false)
  delete p.visual
  delete p.finish
  const old = restoreProfile({ ...p, ribbon: true, skin: 'Silver' })
  assert.equal(old.visual, 'Ribbon')
  assert.equal(old.skin, 'Silver')
  assert.equal(old.finish, 'Classic')
  const broken = restoreProfile({ ...p, finish: '???', ambience: true, space: 'bad', taps: 'true', mix: -20 })
  assert.equal(broken.finish, 'Classic')
  assert.equal(broken.ambience || broken.taps, false)
  assert.equal(broken.mix, 0)
})

test('all finishes, meters and spaces restore per profile', () => {
  const profile = newProfile('Desk')
  for (const finish of finishes) for (const visual of visuals) for (const space of Object.keys(spaces)) {
    const p = restoreProfile({ ...profile, finish, visual, roomMode: visual, space, ambience: true, mix: 75, taps: true })
    assert.deepEqual([p.finish, p.visual, p.roomMode, p.space, p.ambience, p.mix, p.taps], [finish, visual, visual, space, true, 75, true])
    assert.equal(visuals.reduce(nextVisual, visual), visual)
  }
})

test('stereo reflections have distinct channels, predelay, finite energy and quiet tails', () => {
  for (const rate of [44100, 48000, 96000]) for (const [name, s] of Object.entries(spaces)) {
    const data = new Float32Array(impulseLength(name, rate))
    const right = new Float32Array(data.length)
    fillImpulse(data, name, rate, 0)
    fillImpulse(right, name, rate, 1)
    const start = Math.round(rate * s.delay)
    assert.equal(right.findIndex(v => v !== 0), start)
    assert.ok(data.slice(0, start).every(v => v === 0))
    const energy = data.reduce((sum, v) => sum + v * v, 0)
    assert.ok(energy > .65 && energy < .98)
    const correlation = data.reduce((sum, v, i) => sum + v * right[i], 0)
    assert.ok(Math.abs(correlation) < .15)
    assert.ok(data.slice(-256).every(v => Math.abs(v) < .001))
    assert.ok(data.length < rate * 3.2)
  }
})

test('zero space mix is dry and increasing the effect leaves room for the return', () => {
  assert.deepEqual(spaceLevels(-5), { direct: 1, reflected: 0 })
  assert.deepEqual(spaceLevels(110), spaceLevels(100))
  for (let i = 1; i <= 100; i++) {
    const { direct, reflected } = spaceLevels(i)
    assert.ok(direct > .5 && reflected > 0 && direct ** 2 + reflected ** 2 < 1)
  }
})

test('button impacts are short, distinct and fade to silence', () => {
  const samples = new Set()
  for (const finish of finishes) {
    const data = impact(finish, 48000)
    samples.add(data[100])
    assert.equal(Math.abs(data[0]), 0)
    assert.ok(data.length < 48000 * .15)
    assert.ok(data.every(v => Math.abs(v) <= 1))
    assert.ok(Math.abs(data.at(-1)) < .003)
  }
  assert.equal(samples.size, finishes.length)
})
