import type { Finish } from './model.ts'

// Times in seconds. Each synthetic stereo impulse contains early reflections
// and a diffuse tail. No part of the playing track enters the impulse buffer.
export const spaces = {
  Studio: { delay: .006, decay: .32, damping: .67, hint: 'Close, warm reflections' },
  Chamber: { delay: .013, decay: .83, damping: .32, hint: 'Bright stone walls' },
  Hall: { delay: .026, decay: 1.65, damping: .56, hint: 'Wide concert stage' },
  Cathedral: { delay: .048, decay: 3.1, damping: .75, hint: 'Long, soft echoes' }
}
export type Space = keyof typeof spaces

// Repeatable independent noise in each ear keeps the stereo field stable on reload.
function noise(seed: number) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return seed / 2147483648
  }
}

export function impulseLength(space: Space, rate: number) {
  const { delay, decay } = spaces[space]
  return Math.ceil((delay + decay) * rate)
}

export function fillImpulse(data: Float32Array, space: Space, rate: number, channel: number) {
  const { delay, decay, damping } = spaces[space]
  const start = Math.round(delay * rate)
  const random = noise(3271 + 723 * channel + start)
  // Keep the same decay in seconds across 44.1, 48 and 96 kHz devices.
  const fade = 0.001 ** (1 / (decay * rate))
  const pole = damping ** (48000 / rate)
  let envelope = 1
  let low = 0
  let dc = 0
  let energy = 0
  const highpass = Math.exp(-2 * Math.PI * 110 / rate)
  data.fill(0)
  for (let i = start; i < data.length; i++) {
    low += (random() - low) * (1 - pole)
    dc += (low - dc) * (1 - highpass)
    const onset = Math.min(1, (i - start) / (rate * .014))
    const value = (low - dc) * envelope * onset
    data[i] = value
    energy += value * value
    envelope *= fade
  }
  const gain = .7 / Math.sqrt(energy || 1)
  for (let i = start; i < data.length; i++) data[i] *= gain
  for (const [i, time] of [0, .33, .82, 1.37, 2.24].entries()) {
    const offset = Math.round((time * delay + (i % 2 === channel ? .0008 : 0)) * rate)
    data[start + offset] += .38 * (-.77) ** i
  }
}

export function spaceLevels(mix: number) {
  const amount = Math.max(0, Math.min(100, mix)) / 100
  return { direct: 1 - .45 * amount, reflected: .59 * amount }
}

// Subtle tactile feedback. Damped resonances model the impact of a button.
// These one-shots are routed separately from the song and the visualizer.
const impacts: Record<Finish, [number, number, number, number]> = {
  Classic: [680, 1690, .006, .55],
  Glass: [2310, 3510, .023, .09],
  Titanium: [1450, 3910, .012, .36],
  Walnut: [410, 890, .009, .35],
  Ceramic: [1180, 2100, .016, .12]
}

export function impact(finish: Finish, rate: number) {
  const [first, second, decay, grain] = impacts[finish]
  const data = new Float32Array(Math.ceil(decay * 6 * rate))
  const random = noise(391)
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    const a = t * Math.PI * 2
    const resonances = .55 * Math.sin(first * a) + .28 * Math.sin(second * a)
    const click = grain * random() * Math.exp(-t * 620)
    data[i] = (resonances + click) * Math.exp(-t / decay) * Math.min(1, t * 2400)
  }
  return data
}
