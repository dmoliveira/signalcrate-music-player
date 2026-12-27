import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { bands, formatTime, presets, type Profile } from './model'
import { Minus, Plus, SlidersVertical } from 'lucide-react'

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
    const resize = new ResizeObserver(measure)
    resize.observe(text)
    measure()
    void document.fonts.ready.then(measure)
    return () => resize.disconnect()
  }, [title])
  return <strong title={title}><span key={title} ref={ref}>{title}</span></strong>
}

export function Meter({ analyzer, ribbon, motion, skin }: {
  analyzer?: AnalyserNode; ribbon: boolean; motion: boolean; skin: Profile['skin']
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current!
    const context = element.getContext('2d')!
    const data = new Uint8Array(analyzer?.frequencyBinCount ?? 1024)
    const signal = new Uint8Array(analyzer?.fftSize ?? 2048)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const bars = element.closest('.deck')?.querySelectorAll<HTMLElement>('.logo-bars i')
    const player = element.closest<HTMLElement>('.player')
    const accent = getComputedStyle(element).getPropertyValue('--accent')
    const active = () => !!analyzer && motion && !reduced.matches
    const columns = 24
    const peaks = new Float32Array(columns)
    const levels = new Float32Array(columns)
    const binSize = analyzer ? analyzer.context.sampleRate / analyzer.fftSize : 24
    // Logarithmic bands keep both bass and treble visible on the small display.
    const edges = Array.from({ length: columns + 1 }, (_, i) =>
      Math.max(1, Math.round(32 * (16000 / 32) ** (i / columns) / binSize)))
    let last = 0
    function draw() {
      const width = element.clientWidth
      const height = element.clientHeight
      const scale = devicePixelRatio
      if (element.width !== Math.round(width * scale) || element.height !== Math.round(height * scale)) {
        element.width = Math.round(width * scale)
        element.height = Math.round(height * scale)
      }
      context.setTransform(scale, 0, 0, scale, 0, 0)
      context.clearRect(0, 0, width, height)
      if (active()) {
        analyzer!.getByteFrequencyData(data)
        const now = performance.now()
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
          const amplitude = Math.max(...levels.subarray(i * 5, i * 5 + 5))
          bar.style.setProperty('--level', String(0.3 + 0.7 * amplitude))
        })
      }
      if (ribbon) {
        if (active()) analyzer!.getByteTimeDomainData(signal)
        for (let line = 0; line < 12; line++) {
          context.beginPath()
          for (let i = 0; i < 160; i++) {
            const x = i * width / 159
            const sample = active() ? signal[i * 9] / 128 - 1 : 0
            const y = height / 2 + sample * height * 0.38 + Math.sin(i / 20 + line * 0.18 + (active() ? performance.now() / 540 : 0)) * (line + 1)
            context.lineTo(x, y)
          }
          context.strokeStyle = line < 6 ? accent : '#72efe8'
          context.globalAlpha = 0.25 + line / 24
          context.stroke()
        }
        context.globalAlpha = 1
      } else {
        context.fillStyle = accent
        const size = width / columns
        const ticks = Math.floor(height / 5)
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
      if (active()) frame = requestAnimationFrame(draw)
    }
    function refresh() {
      cancelAnimationFrame(frame)
      data.fill(0)
      levels.fill(0)
      peaks.fill(0)
      player?.style.removeProperty('--energy')
      bars?.forEach(bar => bar.style.removeProperty('--level'))
      draw()
    }
    refresh()
    reduced.addEventListener('change', refresh)
    const resize = new ResizeObserver(refresh)
    resize.observe(element)
    return () => {
      cancelAnimationFrame(frame)
      reduced.removeEventListener('change', refresh)
      resize.disconnect()
      player?.style.removeProperty('--energy')
    }
  }, [analyzer, ribbon, motion, skin])
  return <canvas className="meter" ref={canvas} aria-hidden="true" />
}

export function Timeline({ peaks, position, duration, seek, skin }: {
  skin: Profile['skin']
  peaks: number[]; position: number; duration: number; seek: (value: number) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [preview, setPreview] = useState<number>()
  const progress = duration ? Math.min(1, position / duration) : 0
  useEffect(() => {
    const element = canvas.current!
    const ctx = element.getContext('2d')!
    const colors = getComputedStyle(element)
    const accent = colors.getPropertyValue('--accent')
    const quiet = colors.getPropertyValue('--quiet')
    function draw() {
      const { clientWidth: width, clientHeight: height } = element
      const scale = devicePixelRatio
      if (element.width !== Math.round(width * scale) || element.height !== Math.round(height * scale)) {
        element.width = Math.round(width * scale)
        element.height = Math.round(height * scale)
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = quiet
      ctx.fillRect(0, height / 2 - 1, width, 2)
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
    const resize = new ResizeObserver(draw)
    resize.observe(element)
    return () => resize.disconnect()
  }, [peaks, progress, skin])
  return <div className="timeline" onPointerMove={event => {
    if (!duration || event.pointerType === 'touch') return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    setPreview(Math.min(1, Math.max(0, (event.clientX - left) / width)))
  }} onPointerLeave={() => setPreview(undefined)}>
    <canvas ref={canvas} className="wave" aria-hidden="true" />
    <input type="range" aria-label="Seek" aria-valuetext={formatTime(position)} min={0} max={duration || 1}
      step="0.1" value={position} disabled={!duration} onChange={event => seek(event.target.valueAsNumber)} />
    {duration > 0 && <i className="playhead" style={{ left: progress * 100 + '%' }} />}
    {duration > 0 && preview !== undefined && <span className="seek-tip" aria-hidden="true"
      style={{ left: preview * 100 + '%' }}>{formatTime(preview * duration)}</span>}
  </div>
}

export const Equalizer = memo(function Equalizer({ profile, update }: {
  profile: Profile; update: (changes: Partial<Profile>) => void
}) {
  const [expanded, expand] = useState(false)
  const values = [profile.preamp, ...profile.gains]
  const set = (index: number, value: number) => {
    const gain = Math.max(-12, Math.min(12, value))
    if (index === 0) update({ preamp: gain, preset: 'Custom' })
    else update({ gains: profile.gains.map((v, i) => i === index - 1 ? gain : v), preset: 'Custom' })
  }
  return <section className="panel eq" aria-label="Equalizer">
    <div className="panel-title"><SlidersVertical size={17} /><h2>Equalizer</h2>
      <button className="toggle" role="switch" aria-checked={profile.eq} aria-label="Equalizer enabled"
        onClick={() => update({ eq: !profile.eq })}><span /></button>
      <select aria-label="Equalizer preset" value={profile.preset} onChange={event => {
        const name = event.target.value as keyof typeof presets
        update({ preset: name, gains: [...presets[name]], preamp: 0, eq: true })
      }}>
        {profile.preset === 'Custom' && <option disabled>Custom</option>}
        {Object.keys(presets).map(name => <option key={name}>{name}</option>)}
      </select>
      <button title="Fine adjustments" aria-label="Fine adjustments" aria-pressed={expanded}
        onClick={() => expand(!expanded)}><SlidersVertical /></button>
    </div>
    <div className={'sliders' + (profile.eq ? '' : ' bypass')}>
      <canvas className="curve" aria-hidden="true" ref={element => {
        if (!element) return
        const ctx = element.getContext('2d')!
        const width = element.clientWidth
        const height = element.clientHeight
        element.width = Math.round(width * devicePixelRatio)
        element.height = Math.round(height * devicePixelRatio)
        ctx.scale(devicePixelRatio, devicePixelRatio)
        ctx.strokeStyle = getComputedStyle(element).getPropertyValue('--accent')
        ctx.lineWidth = 1.5
        ctx.beginPath()
        profile.gains.forEach((gain, i) => {
          const x = (i + 1.5) * width / 11
          const y = height / 2 - gain * (height - 9) / 24
          ctx.lineTo(x, y)
        })
        ctx.stroke()
      }} />
      {values.map((value, i) => {
        const frequency = bands[i - 1]
        const label = !i ? 'Preamp' : frequency >= 1000 ? frequency / 1000 + 'k' : String(frequency)
        return <div key={i} className="band">
          <input type="range" min="-12" max="12" step="0.5" aria-label={i ? frequency + ' Hz' : label}
            aria-valuetext={value + ' dB'} value={value} onDoubleClick={() => set(i, 0)}
            onChange={event => set(i, event.target.valueAsNumber)} />
          <span>{label}</span><output>{value > 0 ? '+' : ''}{value}<small> dB</small></output>
          {expanded && <div className="adjust">
            <button aria-label={'Lower ' + label} onClick={() => set(i, value - 0.5)}><Minus /></button>
            <button aria-label={'Raise ' + label} onClick={() => set(i, value + 0.5)}><Plus /></button>
          </div>}
        </div>
      })}
    </div>
  </section>
})
