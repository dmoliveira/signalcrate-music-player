import { spectralHistory } from './spectrum'

// Bass to treble from left to right. Older readings recede toward the horizon.
// The room and compact displays share the projection, with different detail budgets.
export function cascadeScene(ctx: CanvasRenderingContext2D, width: number, height: number, columns: number,
  accent: string, highlight: string, large: boolean) {
  const depth = large ? 52 : 13
  const history = spectralHistory(depth, columns, large ? 74 : 110)
  const sky = ctx.createRadialGradient(width * .54, height * .53, 0, width * .54, height * .53, Math.max(width, height) * .73)
  sky.addColorStop(0, '#243159')
  sky.addColorStop(.48, '#0b112b')
  sky.addColorStop(1, '#030612')
  const line = ctx.createLinearGradient(0, 0, width, 0)
  line.addColorStop(0, '#67adff')
  line.addColorStop(.22, accent)
  line.addColorStop(.51, highlight)
  line.addColorStop(.8, accent)
  line.addColorStop(1, '#9b83ff')
  const haze = ctx.createLinearGradient(0, 0, 0, height)
  haze.addColorStop(0, '#070d20')
  haze.addColorStop(.52, '#070d20aa')
  haze.addColorStop(1, '#070d20f0')
  const span = columns - 1
  const envelope = Float32Array.from({ length: columns }, (_, i) => Math.sin(Math.PI * i / span) ** .55)
  const points = new Float32Array(columns)
  const stars = Array.from({ length: large ? 130 : 0 }, (_, i) => [
    (i * .61803398875 % 1) * width, ((i + 7) ** 2 * .37345 % 1) * height * .54, .6 + (i % 5) * .24
  ])
  return (levels: Float32Array, time: number) => {
    const offset = history.push(time, levels)
    ctx.save()
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#efffff'
    ctx.globalAlpha = .47
    for (const [x, y, r] of stars) ctx.fillRect(x, y, r, r)
    ctx.lineJoin = 'round'
    const stroke = Math.max(1, Math.min(2, width / 1000))
    for (let i = depth - 1; i >= 0; i--) {
      const z = 1 - (i + offset) / depth
      const row = history.row(i)
      const perspective = .52 + .68 * z
      const step = width * perspective / span
      const start = (width - step * span) * .5
      const baseline = height * (.36 + .62 * z * z)
      for (let j = 0; j < columns; j++) {
        const t = j / span
        const terrain = .065 + .04 * Math.cos(12 * t + z * 6) + .024 * Math.sin(23 * t - z * 7)
        points[j] = baseline - envelope[j] * height * (terrain + .44 * perspective * row[j] ** 1.5)
      }
      ctx.beginPath()
      ctx.moveTo(start, baseline)
      for (let j = 1; j < columns - 1; j++) {
        ctx.quadraticCurveTo(start + j * step, points[j], start + (j + .5) * step, (points[j] + points[j + 1]) / 2)
      }
      ctx.lineTo(start + span * step, baseline)
      ctx.globalAlpha = .2 + .68 * z
      ctx.fillStyle = haze
      ctx.fill()
      ctx.strokeStyle = line
      ctx.globalAlpha = .14 + .77 * z
      ctx.lineWidth = i === 0 ? 1.6 * stroke : stroke
      ctx.stroke()
      if (i === 0 || (large && i % 5 === 0)) {
        ctx.lineWidth = 7 * stroke
        ctx.globalAlpha = .105 * z
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}
