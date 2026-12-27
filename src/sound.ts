// Independent of the ten graphic EQ bands. Each row is a shelf / bell / bell / shelf curve in dB.
export const colors = {
  Off: { gains: [0, 0, 0, 0], drive: 0, trim: 0, hint: 'Original tone' },
  Rock: { gains: [2.5, -2, 3.5, 1.5], drive: .28, trim: 4.5, hint: 'Punchy lows, guitar bite and soft saturation' },
  Calm: { gains: [1, 1.5, -2, -5], drive: 0, trim: 1.5, hint: 'Warm mids and softer highs' },
  Acoustic: { gains: [-1, -.5, 1.5, 2.5], drive: 0, trim: 3, hint: 'Clear strings and open highs' },
  Club: { gains: [5, -2, .5, 2], drive: .12, trim: 5.5, hint: 'Deep bass and bright percussion' },
  Vocal: { gains: [-3, -1.5, 3, 1], drive: 0, trim: 3.5, hint: 'Bring the singer forward' },
  'Lo-fi': { gains: [-3, 3, -1.5, -6], drive: .36, trim: 4, hint: 'Soft edges and a grainy midrange' },
  Air: { gains: [-.5, -2, 1, 4.5], drive: 0, trim: 5, hint: 'Open cymbals and delicate upper detail' },
  Tape: { gains: [1, 2, -1, -4], drive: .46, trim: 3, hint: 'Rounded treble and warm saturation' }
}
export type Tone = keyof typeof colors
export type Sound = { tone: Tone; amount: number }
export const stages = [
  ['lowshelf', 115, .7], ['peaking', 350, .9], ['peaking', 2450, .95], ['highshelf', 6700, .7]
] as const

export function toneSettings({ tone, amount }: Sound) {
  const item = colors[tone]
  const blend = Math.max(0, Math.min(100, amount)) / 100
  return {
    gains: item.gains.map(db => db * blend),
    wet: item.drive * blend,
    trim: -item.trim * blend
  }
}

export function saturationCurve() {
  const samples = new Float32Array(4097)
  for (let i = 0; i < samples.length; i++) {
    const x = 2 * i / (samples.length - 1) - 1
    samples[i] = Math.tanh(2 * x) / Math.tanh(2)
  }
  return samples
}
