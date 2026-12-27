import { useEffect, useRef, useState } from 'react'
import { bands, formatTime, presets, type Profile } from './model'
import { Minus, Plus, SlidersVertical } from 'lucide-react'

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
    const accent = getComputedStyle(element).getPropertyValue('--accent')
    const active = () => !!analyzer && motion && !reduced.matches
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
        bars?.forEach((bar, i) => {
          const amplitude = data[2 + 6 * i] / 255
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
        const columns = 24
        context.fillStyle = accent
        for (let i = 0; i < columns; i++) {
          const level = data[Math.floor(2 + 1.24 ** i)] / 255
          const bars = Math.max(1, Math.round(level * height / 5))
          for (let j = 0; j < bars; j++) {
            context.fillRect(i * width / columns, height - 5 * (j + 1), width / columns - 2, 3)
          }
        }
      }
      if (active()) frame = requestAnimationFrame(draw)
    }
    function refresh() {
      cancelAnimationFrame(frame)
      data.fill(0)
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
    }
  }, [analyzer, ribbon, motion, skin])
  return <canvas className="meter" ref={canvas} aria-hidden="true" />
}

export function Timeline({ peaks, position, duration, seek }: {
  peaks: number[]; position: number; duration: number; seek: (value: number) => void
}) {
  const progress = duration ? Math.min(1, position / duration) * 100 : 0
  return <div className="timeline">
    <div className="wave" aria-hidden="true">
      {peaks.map((peak, i) => <i key={i} style={{
        height: Math.max(5, Math.sqrt(peak) * 100) + '%',
        background: i / peaks.length * 100 < progress ? 'var(--accent)' : 'var(--quiet)'
      }} />)}
    </div>
    <input type="range" aria-label="Seek" aria-valuetext={formatTime(position)} min={0} max={duration || 1}
      step="0.1" value={position} disabled={!duration} onChange={event => seek(event.target.valueAsNumber)} />
    {duration > 0 && <i className="playhead" style={{ left: progress + '%' }} />}
  </div>
}

export function Equalizer({ profile, update }: { profile: Profile; update: (changes: Partial<Profile>) => void }) {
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
}
