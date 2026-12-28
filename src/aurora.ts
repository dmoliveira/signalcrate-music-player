import type { Skin } from './model'

type Context = CanvasRenderingContext2D
const palettes = {
  Cobalt: ['#070d27', '#143476', '#bbe8ff', '#4ccfff', '#5b69ff'],
  Dusk: ['#210a27', '#79345e', '#ffdb9c', '#ff866d', '#ba42e5'],
  Mono: ['#0a0b13', '#303746', '#edefff', '#ffffff', '#93abc4'],
  Graphite: ['#031622', '#124550', '#85ffe6', '#baff61', '#9372fc'],
  Silver: ['#071529', '#1c4a82', '#c4eaff', '#61f9ff', '#b577fe'],
  Ultraviolet: ['#100c2f', '#543177', '#ffb8ff', '#ff59e5', '#61deff'],
  Amber: ['#1c1127', '#833b47', '#fff0c3', '#ffab44', '#ff426d'],
  Lagoon: ['#031329', '#074665', '#75bcff', '#4affd6', '#a679ff'],
  Arcade: ['#0f122b', '#243071', '#ffc891', '#6aff8f', '#f860ef']
} satisfies Record<Skin, string[]>

function randomSequence() {
  let n = 7269
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296)
}

function halo(ctx: Context, x: number, y: number, radius: number, color: string) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
  glow.addColorStop(0, color)
  glow.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = glow
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

// Draw the sky and the silhouettes once per size or palette change.
function sky(ctx: Context, w: number, h: number, [night, dusk, ice, light, violet]: string[]) {
  const random = randomSequence()
  const colors = ctx.createLinearGradient(0, 0, 0, h)
  colors.addColorStop(0, '#020619')
  colors.addColorStop(.45, night)
  colors.addColorStop(.85, dusk)
  colors.addColorStop(1, ice)
  ctx.fillStyle = colors
  ctx.fillRect(0, 0, w, h)
  halo(ctx, w * .13, h * .66, w * .42, violet + '52')
  halo(ctx, w * .64, h, w * .5, light + '52')
  for (let i = 0; i < w * h / 540; i++) {
    const x = random() * w
    const y = random() * h
    const r = .26 + random() ** 5 * 1.15
    ctx.globalAlpha = (.2 + random() * .78) * (1 - y / h * .5)
    if (r > 1.25) halo(ctx, x, y, r * 6, ice + '66')
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  const radius = Math.min(w, h) * .042
  const x = w * .79, y = h * .37
  halo(ctx, x, y, radius * 6, ice + '58')
  halo(ctx, x, y, radius * 2.4, '#ffffff6b')
}

function moon(ctx: Context, w: number, h: number, ice: string) {
  const x = w * .79, y = h * .37, radius = Math.min(w, h) * .042
  const light = ctx.createRadialGradient(x - radius * .48, y - radius * .34, 0, x, y, radius)
  light.addColorStop(0, '#ffffff')
  light.addColorStop(.76, '#edf7ff')
  light.addColorStop(1, ice)
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = light
  ctx.fill()
  const random = randomSequence()
  ctx.fillStyle = '#647ad915'
  for (let i = 0; i < 52; i++) {
    const dx = random() * 2 - 1, dy = random() * 2 - 1
    ctx.beginPath()
    ctx.arc(x + dx * radius, y + dy * radius, radius * (.03 + .26 * random() ** 4), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function shore(ctx: Context, w: number, h: number, [night, dusk, ice]: string[]) {
  const random = randomSequence()
  moon(ctx, w, h, ice)
  // Successive midpoints give each ridge a craggy outline at several scales.
  const faces = [
    [.82,.69,.82,.72,.86,.84,.89,.8,.75,.62,.81],
    [.69,.78,.67,.82,.91,.87,.93,.83,.86,.74,.69],
    [.75,.82,.81,.89,.93,.98,.97,.91,.9,.82,.78],
    [.8,.89,.96,.96,.995,1,1,.98,.94,.92,.79]
  ]
  for (const [layer, points] of faces.entries()) {
    let ridge = points
    while (ridge.length < w) {
      const scale = .72 / (ridge.length ** .86)
      const next: number[] = []
      for (let i = 1; i < ridge.length; i++) {
        next.push(ridge[i - 1], (ridge[i - 1] + ridge[i]) / 2 + (random() - .5) * scale)
      }
      ridge = [...next, ridge.at(-1)!]
    }
    const path = new Path2D()
    path.moveTo(0, h)
    const dx = w / (ridge.length - 1)
    for (const [i, value] of ridge.entries()) path.lineTo(i * dx, value * h)
    path.lineTo(w, h)
    path.closePath()
    const gradient = ctx.createLinearGradient(0, h * .58, 0, h)
    gradient.addColorStop(0, [dusk, night, night, '#030912'][layer])
    gradient.addColorStop(1, [ice, dusk, night, '#020611'][layer])
    ctx.fillStyle = gradient
    ctx.fill(path)
    if (layer < 2) {
      ctx.save()
      ctx.clip(path)
      ctx.fillStyle = ice
      // Thin light-facing facets run down from the snowline.
      for (let i = 1; i < ridge.length - 5; i += 2) {
        if (ridge[i] >= ridge[i + 5] || ridge[i] > .82) continue
        const x = i * dx, y = ridge[i] * h
        ctx.globalAlpha = (.85 - ridge[i]) * (layer ? .8 : 1.8)
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + dx * (6 + random() * 20), y + random() * h * .083)
        ctx.lineTo(x + dx * 4, y)
        ctx.fill()
      }
      ctx.restore()
    } else {
      // Tiny lights trace a far shore. Vary the gaps independently of the trees.
      if (layer === 3) {
        ctx.save()
        for (let i = Math.floor(.35 * ridge.length); i < ridge.length * .68; i++) {
          if (random() > .11 || ridge[i] < .94) continue
          const x = i * dx, y = Math.min(h - 2, ridge[i] * h - 3)
          halo(ctx, x, y, 4, '#ffba5261')
          ctx.fillStyle = '#ffdf9b'
          ctx.fillRect(x, y, 1.4, 1)
        }
        ctx.restore()
      }
      for (let i = 0; i < ridge.length; i += 2) {
        const x = i * dx, y = ridge[i] * h
        const height = (1 + random() ** 2 * 11) * (layer - 1) * Math.min(1.6, h / 480)
        ctx.beginPath()
        ctx.moveTo(x - height / 5, y + 2)
        ctx.lineTo(x, y - height)
        ctx.lineTo(x + height / 5, y + 2)
        ctx.fill()
      }
    }
  }
}

function curtains(ctx: Context, w: number, h: number, levels: Float32Array, time: number, colors: string[], wide: boolean) {
  const [, , ice, light, violet] = colors
  const steps = Math.ceil(Math.min(w, wide ? 720 : 150))
  const t = time / 3000
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let layer = 0; layer < 3; layer++) {
    const color = [violet, ice, light][layer]
    const edge = new Path2D()
    const beam = ctx.createLinearGradient(0, -1, 0, .08)
    beam.addColorStop(0, color + '00')
    beam.addColorStop(.48, color + '18')
    beam.addColorStop(.83, color + '79')
    beam.addColorStop(.915, color + 'e0')
    beam.addColorStop(.936, color + '92')
    beam.addColorStop(1, color + '00')
    ctx.fillStyle = beam
    for (let i = 0; i <= steps; i++) {
      const x = i / steps
      const k = x * (levels.length - 1)
      const j = Math.floor(k)
      const f = k - j
      const energy = levels[j] + (levels[Math.min(j + 1, levels.length - 1)] - levels[j]) * f * f * (3 - 2 * f)
      const fold = x * 8.3 + Math.cos(x * 12 + t * .42) * .53 + .54 * Math.sin(t + layer) +
        .085 * Math.sin(x * 38 + layer * 1.8 - t * .8) + layer * 2.6
      const crest = Math.sin(fold) * .12 + Math.cos(2.45 * fold + t) * .044 + Math.sin(4 * fold - t * 1.3) * .014
      const flicker = Math.sin(i * 45.791 + t) * Math.cos(i * 7.831 - t)
      const height = h * (.68 + energy * .24 + .1 * flicker + .1 * Math.cos(8 * fold))
      const y = h * (.51 + .094 * layer + crest * Math.min(1, .58 + .23 * w / h) - energy * .18)
      const strength = .55 + .28 * Math.cos(fold * 1.5) + .14 * flicker
      const left = x * w
      ctx.save()
      ctx.translate(left, y)
      // Taper the tilt to zero at the edges of a narrow screen.
      ctx.transform(1, 0, Math.min(w, height) * (x - .6) * .31 * Math.sin(Math.PI * x), height, 0, 0)
      ctx.globalAlpha = Math.min(1, (.38 + layer * .17 + energy * .35) * strength)
      ctx.fillRect(0, -1, w / steps + .35, 1.09)
      ctx.restore()
      edge.lineTo(left, y)
    }
    ctx.strokeStyle = color
    ctx.lineWidth = wide ? 1.4 : 1
    ctx.globalAlpha = wide ? .28 : .76
    ctx.stroke(edge)
  }
  ctx.restore()
}

// The large canvas reflects the live spectrum into a rippled lake. Small scopes
// share the same analyser and draw only the three bands of light.
export function auroraScene(ctx: Context, w: number, h: number, skin: Skin, panorama: boolean) {
  const colors = palettes[skin]
  if (!panorama) {
    return (data: Float32Array, time: number) => curtains(ctx, w, h, data, time, colors, false)
  }
  const horizon = Math.round(h * .65)
  const generate = (painter?: typeof sky) => {
    const canvas = ctx.canvas.ownerDocument.createElement('canvas')
    canvas.width = Math.ceil(w)
    canvas.height = horizon
    painter?.(canvas.getContext('2d')!, w, horizon, colors)
    return canvas
  }
  const stars = generate(sky)
  const mountains = generate(shore)
  const field = generate()
  const layer = field.getContext('2d')!
  const depth = ctx.createLinearGradient(0, horizon, 0, h)
  depth.addColorStop(0, colors[0] + '63')
  depth.addColorStop(.75, colors[0] + 'c8')
  depth.addColorStop(1, '#010615fa')
  return (data: Float32Array, time: number) => {
    layer.drawImage(stars, 0, 0)
    curtains(layer, w, horizon, data, time, colors, true)
    layer.drawImage(mountains, 0, 0)
    ctx.drawImage(field, 0, 0)
    ctx.save()
    ctx.translate(0, horizon)
    ctx.scale(1, -1)
    const water = h - horizon
    for (let i = 0; i < water;) {
      const span = Math.min(water - i, 1 + Math.floor((water + i * 3) / 230))
      const ripples = Math.sin(i * 1.8 + time / 850) + .55 * Math.sin(i * .54 - time / 637)
      const offset = (1 + i * .05) * ripples
      const sy = horizon * (1 - .92 * (i + span) / water)
      ctx.drawImage(field, 0, sy, w, Math.max(1, .92 * horizon * span / water), offset - 30, -i - span, w + 60, span + .5)
      i += span
    }
    ctx.restore()
    ctx.fillStyle = depth
    ctx.fillRect(0, horizon, w, water)
  }
}
