import { bands } from './model.ts'

// Group the analyser's linear FFT bins into octave-wide EQ columns. The
// lowest bands can share one bin when the device uses a high sample rate.
export function octaveBins(sampleRate: number, size: number) {
  const bin = sampleRate / size
  const limit = size / 2
  return bands.map((center, i) => {
    const low = i ? Math.sqrt(center * bands[i - 1]) : 20
    const high = i + 1 < bands.length ? Math.sqrt(center * bands[i + 1]) : 22000
    const start = Math.max(1, Math.ceil(low / bin))
    return [start, Math.min(limit, Math.max(start + 1, Math.ceil(high / bin)))] as const
  })
}

export function octavePeaks(data: Uint8Array, bins: ReturnType<typeof octaveBins>, levels: Float32Array, elapsed: number) {
  const fall = Math.exp(-elapsed * 4)
  for (let band = 0; band < bins.length; band++) {
    const [start, end] = bins[band]
    let peak = 0
    for (let j = start; j < end; j++) peak = Math.max(peak, data[j])
    levels[band] = Math.max(peak / 255, levels[band] * fall)
  }
}

// Fixed-size ring of frequency levels, never audio samples. Insert at most
// once per interval. A suspended tab should resume without a backlog.
export function spectralHistory(depth: number, columns: number, interval: number) {
  const rows = Array.from({ length: depth }, () => new Float32Array(columns))
  let latest = -1
  let head = depth - 1
  return {
    push(now: number, levels: Float32Array) {
      if (latest < 0 || now - latest >= interval) {
        if (latest >= 0 && now - latest > interval * depth) rows.forEach(row => row.fill(0))
        latest = now
        head = (head + 1) % depth
      }
      rows[head].set(levels)
      return (now - latest) / interval
    },
    row(age: number) { return rows[(head - age + depth) % depth] }
  }
}
