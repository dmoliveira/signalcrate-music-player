import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Region } from './section'
import { cascadeScene } from './cascade'
import { auroraScene } from './aurora'
import { watchSize } from './resize'
import type { Player } from './audio'
import { TapeMeters } from './TapeDeck'
import { formatTime, type Profile } from './model'

export function TrackTitle({ title }: { title: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const text = ref.current!
    function measure() {
      const overflow = Math.max(0, text.scrollWidth - text.clientWidth)
      text.style.setProperty('--travel', -overflow + 'px')
      text.style.setProperty('--travel-time', (3 + overflow / 34) + 's')
      text.toggleAttribute('data-overflow', overflow > 2)
    }
    measure()
    void text.ownerDocument.fonts.ready.then(() => { if (text.isConnected) measure() })
    return watchSize(text, measure)
  }, [title])
  return <strong data-tip={title}><span key={title} ref={ref}>{title}</span></strong>
}

type MeterProps = {
  player?: Player | null
  panorama?: boolean
  analyzer?: AnalyserNode; visual: Profile['visual']; motion: boolean; skin: Profile['skin']
}
export function Meter(props: MeterProps) {
  if (props.visual === 'Tape') return <TapeMeters player={props.motion && props.analyzer ? props.player : undefined} />
  return <Scope {...props} />
}

function Scope({ analyzer, visual, motion, skin, panorama = false }: MeterProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current!
    const context = element.getContext('2d')!
    const win = element.ownerDocument.defaultView ?? window
    if (!element.ownerDocument.defaultView) return
    const data = new Uint8Array(analyzer?.frequencyBinCount ?? 1024)
    const signal = new Uint8Array(analyzer?.fftSize ?? 2048)
    let frame = 0
    const bars = element.closest('.deck')?.querySelectorAll<HTMLElement>('.logo-bars i')
    const player = element.closest<HTMLElement>('.player')
    let accent = ''
    let highlight = ''
    const active = () => !!analyzer && motion
    const columns = visual === 'Cascade' ? (panorama ? 72 : 36) : 24
    const peaks = new Float32Array(columns)
    const levels = new Float32Array(columns)
    const binSize = analyzer ? analyzer.context.sampleRate / analyzer.fftSize : 24
    // Logarithmic bands keep both bass and treble visible on the small display.
    const edges = Array.from({ length: columns + 1 }, (_, i) =>
      Math.max(1, Math.round(32 * (16000 / 32) ** (i / columns) / binSize)))
    let last = 0
    let cascade: ReturnType<typeof cascadeScene> | undefined
    let aurora: ReturnType<typeof auroraScene> | undefined
    function draw() {
      // A detached window can lose its browsing context before React runs cleanup.
      if (!element.isConnected || !element.ownerDocument.defaultView) return
      const now = win.performance.now()
      if ((cascade || panorama && aurora) && active() && now - last < 30) {
        frame = win.requestAnimationFrame(draw)
        return
      }
      const cw = element.clientWidth, ch = element.clientHeight
      if (!cw || !ch) return
      // Bound the landscape buffers and work per frame on Retina and 4K displays.
      const ratio = panorama ? Math.min(win.devicePixelRatio, 1.5, 1600 / cw, 1100 / ch) : win.devicePixelRatio
      const dw = Math.max(1, Math.round(cw * ratio)), dh = Math.max(1, Math.round(ch * ratio))
      if (element.width !== dw || element.height !== dh) {
        element.width = dw
        element.height = dh
        aurora = undefined
        cascade = undefined
      }
      const width = panorama ? dw : cw
      const height = panorama ? dh : ch
      const scale = panorama ? 1 : ratio
      context.setTransform(scale, 0, 0, scale, 0, 0)
      context.clearRect(0, 0, width, height)
      if (active()) {
        analyzer!.getByteFrequencyData(data)
        const elapsed = Math.min(0.1, (now - last) / 1000)
        last = now
        for (let i = 0; i < columns; i++) {
          const end = Math.max(edges[i] + 1, edges[i + 1])
          let value = 0
          for (let k = edges[i]; k < end && k < data.length; k++) value = Math.max(value, data[k])
          levels[i] = Math.max(value / 255, levels[i] - elapsed * 2.5)
          peaks[i] = Math.max(levels[i], peaks[i] - elapsed * 0.8)
        }
        const energy = Math.sqrt(levels.reduce((sum, value) => sum + value * value, 0) / columns)
        player?.style.setProperty('--energy', energy.toFixed(2))
        bars?.forEach((bar, i) => {
          const count = Math.ceil(columns / 5)
          const amplitude = Math.max(...levels.subarray(i * count, i * count + count))
          bar.style.setProperty('--level', String(0.3 + 0.7 * amplitude))
        })
      }
      if (visual === 'Cascade') {
        cascade ??= cascadeScene(context, width, height, columns, accent, highlight, panorama)
        cascade(levels, active() ? last : 0)
      } else if (visual === 'Aurora') {
        aurora ??= auroraScene(context, width, height, skin, panorama)
        aurora(levels, active() ? last : 0)
      } else if (visual === 'Prism') {
        prism(context, width, height, levels, accent, highlight, active() ? last : 0)
      } else if (visual === 'Ribbon') {
        if (active()) analyzer!.getByteTimeDomainData(signal)
        for (let line = 0; line < 12; line++) {
          context.beginPath()
          for (let i = 0; i < 160; i++) {
            const x = i * width / 159
            const sample = active() ? signal[i * 9] / 128 - 1 : 0
            const y = height / 2 + sample * height * 0.38 + Math.sin(i / 20 + line * 0.18 + (active() ? performance.now() / 540 : 0)) * (line + 1)
            context.lineTo(x, y)
          }
          context.strokeStyle = line < 6 ? accent : highlight
          context.globalAlpha = 0.25 + line / 24
          context.stroke()
        }
        context.globalAlpha = 1
      } else {
        const gradient = context.createLinearGradient(0, height, 0, 0)
        gradient.addColorStop(0, accent)
        gradient.addColorStop(.55, accent)
        gradient.addColorStop(1, highlight)
        context.fillStyle = gradient
        const size = width / columns
        const ticks = Math.max(1, Math.floor(height / 5))
        for (let i = 0; i < columns; i++) {
          const lit = Math.max(1, Math.round(levels[i] * ticks))
          const peak = Math.round(peaks[i] * ticks)
          for (let j = 0; j < lit; j++) {
            context.globalAlpha = 0.45 + 0.55 * j / ticks
            context.fillRect(i * size, height - 5 * (j + 1), size - 2, 3)
          }
          if (peak > lit) {
            context.globalAlpha = 1
            context.fillRect(i * size, height - 5 * peak, size - 2, 2)
          }
        }
        context.globalAlpha = 1
      }
      if (active()) frame = win.requestAnimationFrame(draw)
    }
    function refresh() {
      if (win.closed || !element.ownerDocument.defaultView) return
      const style = win.getComputedStyle(element)
      // In a new pop-out the stylesheet may still be loading. Until the CSS sizes
      // the canvas, changing its bitmap would change its layout on every resize.
      // ResizeObserver refreshes the meter as soon as the skin is applied.
      accent = style.getPropertyValue('--accent').trim()
      if (!accent) return
      highlight = style.getPropertyValue('--highlight').trim() || accent
      win.cancelAnimationFrame(frame)
      data.fill(0)
      levels.fill(0)
      peaks.fill(0)
      player?.style.removeProperty('--energy')
      bars?.forEach(bar => bar.style.removeProperty('--level'))
      draw()
    }
    refresh()
    const stop = watchSize(element, refresh)
    return () => {
      if (!win.closed) win.cancelAnimationFrame(frame)
      stop()
      player?.style.removeProperty('--energy')
    }
  }, [analyzer, visual, motion, skin, panorama])
  return <canvas className="meter" data-visual={visual} ref={canvas} aria-hidden="true" />
}

export function Timeline({ peaks, position, duration, seek, skin, buffered, region, label = 'Seek' }: {
  region?: Region
  label?: string
  buffered: [number, number][]
  skin: Profile['skin']
  peaks: number[]; position: number; duration: number; seek: (value: number) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [preview, setPreview] = useState<number>()
  const [draft, setDraft] = useState<number>()
  const dragging = useRef(false)
  const value = draft ?? position
  const progress = duration ? Math.min(1, value / duration) : 0
  function pointerTime(input: HTMLInputElement, x: number) {
    const rect = input.parentElement!.getBoundingClientRect()
    return Math.min(duration, Math.max(0, (x - rect.left) / Math.max(1, rect.width) * duration))
  }
  useEffect(() => {
    const element = canvas.current!
    const ctx = element.getContext('2d')!
    const win = element.ownerDocument.defaultView ?? window
    function draw() {
      // A detached window can lose its browsing context before React runs cleanup.
      if (!element.isConnected || !element.ownerDocument.defaultView) return
      const style = win.getComputedStyle(element)
      const accent = style.getPropertyValue('--accent').trim()
      if (!accent) return
      const quiet = style.getPropertyValue('--quiet')
      const { clientWidth: width, clientHeight: height } = element
      const scale = win.devicePixelRatio
      if (element.width !== Math.round(width * scale) || element.height !== Math.round(height * scale)) {
        element.width = Math.round(width * scale)
        element.height = Math.round(height * scale)
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = quiet
      ctx.fillRect(0, height / 2 - 1, width, 2)
      if (duration) {
        ctx.fillStyle = style.getPropertyValue('--highlight') || accent
        ctx.globalAlpha = .62
        for (const [start, end] of buffered) {
          ctx.fillRect(width * start / duration, height / 2 - 1.5, width * (end - start) / duration, 3)
        }
        ctx.globalAlpha = 1
      }
      ctx.fillStyle = accent
      ctx.fillRect(0, height / 2 - 1, width * progress, 2)
      const count = Math.min(peaks.length, Math.floor(width / 2))
      for (let i = 0; i < count; i++) {
        const start = Math.floor(i * peaks.length / count)
        const end = Math.floor((i + 1) * peaks.length / count)
        let peak = 0
        for (let j = start; j < end; j++) peak = Math.max(peak, peaks[j])
        if (!peak) continue
        const h = Math.min(height, Math.max(3, Math.sqrt(peak) * height))
        ctx.fillStyle = i / count < progress ? accent : quiet
        ctx.fillRect(i * width / count, (height - h) / 2, width / count - 1, h)
      }
    }
    draw()
    return watchSize(element, draw)
  }, [peaks, progress, skin, duration, buffered])
  return <div className="timeline" onPointerMove={event => {
    if (!duration || event.pointerType === 'touch') return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    setPreview(Math.min(1, Math.max(0, (event.clientX - left) / width)))
  }} onPointerLeave={() => setPreview(undefined)}>
    <canvas ref={canvas} className="wave" aria-hidden="true" />
    {region && duration > 0 && <span className="region" aria-hidden="true" data-active={!!region.end}
      style={{ left: region.start * 100 / duration + '%', width: ((region.end ?? region.start) - region.start) * 100 / duration + '%' }} />}
    <input type="range" aria-label={label} aria-valuetext={formatTime(value)} min={0} max={duration || 1}
      step="0.1" value={value} disabled={!duration}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        // Use waveform coordinates even if the native thumb loses tracking in WebKit.
        event.preventDefault()
        event.currentTarget.focus({ preventScroll: true })
        event.currentTarget.setPointerCapture(event.pointerId)
        dragging.current = true
        setDraft(pointerTime(event.currentTarget, event.clientX))
      }}
      onPointerMove={event => {
        if (dragging.current && event.isPrimary) setDraft(pointerTime(event.currentTarget, event.clientX))
      }}
      onChange={event => { if (!dragging.current) seek(event.target.valueAsNumber) }}
      onPointerUp={event => {
        if (!dragging.current || !event.isPrimary) return
        dragging.current = false
        setDraft(undefined)
        seek(pointerTime(event.currentTarget, event.clientX))
      }}
      onLostPointerCapture={() => { dragging.current = false; setDraft(undefined) }}
      onBlur={() => { dragging.current = false; setDraft(undefined) }} />
    {duration > 0 && <i className="playhead" style={{ left: progress * 100 + '%' }} />}
    {duration > 0 && (preview !== undefined || draft !== undefined) && <span className="seek-tip" aria-hidden="true"
      style={{ left: (draft !== undefined ? progress : preview!) * 100 + '%' }}>{formatTime(draft ?? preview! * duration)}</span>}
  </div>
}

// Three translucent spectral ridges, with frequency on the horizontal axis.
// Subdivide the log bins for a smooth contour on the large room display.
function prism(ctx: CanvasRenderingContext2D, width: number, height: number, levels: Float32Array,
  accent: string, highlight: string, time: number) {
  const light = ctx.createLinearGradient(0, 0, width, 0)
  light.addColorStop(0, accent)
  light.addColorStop(.27, highlight)
  light.addColorStop(.54, accent)
  light.addColorStop(.78, highlight)
  light.addColorStop(1, accent)
  ctx.save()
  ctx.translate(0, height / 2)
  const count = levels.length
  const steps = Math.min(198, Math.max(60, Math.floor(width / 2)))
  for (let layer = 2; layer >= 0; layer--) {
    const line = new Path2D()
    for (let i = 0; i <= steps; i++) {
      const x = i / steps
      const phase = 2 * Math.PI * x
      const bin = x * (count - 1)
      const left = Math.floor(bin)
      const f = bin - left
      const level = levels[left] + (levels[Math.min(count - 1, left + 1)] - levels[left]) * f * f * (3 - 2 * f)
      const drift = Math.sin(phase * (1.35 + layer * .74) - time * .0017 + layer * 2)
      const envelope = Math.sin(Math.PI * x) ** .6
      const rise = .1 + drift * .088 + .05 * Math.cos(phase * 3.6 + layer + time * .0012)
      const y = Math.min(.48, Math.max(.01, rise * envelope + level * (.34 - .05 * layer)))
      line.lineTo(x * width, -height * y)
    }
    for (const mirror of [false, true]) {
      ctx.save()
      if (mirror) ctx.scale(1, -.86)
      const shade = ctx.createLinearGradient(0, -height / 2, 0, 0)
      shade.addColorStop(0, layer === 1 ? accent : highlight)
      shade.addColorStop(1, layer === 1 ? highlight : accent)
      ctx.fillStyle = shade
      ctx.globalAlpha = mirror ? .13 : .2
      ctx.fill(line)
      ctx.strokeStyle = layer === 0 ? light : layer === 1 ? highlight : accent
      ctx.globalAlpha = (mirror ? .56 : .98) - layer * .16
      ctx.lineWidth = layer ? 1 : 1.65
      ctx.stroke(line)
      ctx.restore()
    }
  }
  ctx.restore()
}
