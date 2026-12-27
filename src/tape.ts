// Radius² grows linearly with tape length. Integrating 1/radius gives
// constant linear tape speed on the two changing packs, even after a seek.
export function reels(seconds: number, duration: number) {
  const core = 41, full = 91
  const timed = Number.isFinite(duration) && duration > 0
  const elapsed = Number.isFinite(seconds) ? Math.max(0, timed ? Math.min(seconds, duration) : seconds) : 0
  const progress = timed ? elapsed / duration : .5
  const radius = (fraction: number) => Math.sqrt(core ** 2 + (full ** 2 - core ** 2) * fraction)
  const left = radius(1 - progress), right = radius(progress)
  const angle = (r: number, start: number) => (17400 * elapsed / ((timed ? start : r) + r)) % 360
  return { left, right, supply: angle(left, full), takeup: angle(right, core) }
}

export const needleAngle = (amplitude: number) => -52 + 104 * Math.min(1, Math.max(0, amplitude))

// Indicative VU scale, 0 at -14 dBFS RMS and the right stop at +3.
// Time-based attack and release keep both channel needles stable on a busy tab.
export function vuLevel(samples: Float32Array, previous: number, seconds: number) {
  let power = 0
  for (const value of samples) power += value * value
  const target = Math.min(1, Math.sqrt(power / Math.max(1, samples.length)) * 10 ** (11 / 20))
  const weight = 1 - Math.exp(-seconds / (target > previous ? .085 : .255))
  return previous + (target - previous) * weight
}
