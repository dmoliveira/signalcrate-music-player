import { memo, useState, type CSSProperties } from 'react'
import { Minus, Plus, RotateCcw, Save, SlidersVertical, Trash2, X, AudioLines } from 'lucide-react'
import { bands, presets, type Profile } from './model'
import { colors, type Tone } from './sound'
import { Picker, options } from './Controls'

export const Equalizer = memo(function Equalizer({ profile, update }: {
  profile: Profile; update: (changes: Partial<Profile>) => void
}) {
  const [expanded, expand] = useState(false)
  const [saving, save] = useState(false)
  const [name, setName] = useState('')
  const values = [profile.preamp, ...profile.gains]
  const custom = profile.savedEQ.find(item => item.name === profile.preset)
  const names = [...Object.keys(presets), ...profile.savedEQ.map(item => item.name)]
  const duplicate = [...names, 'Custom'].some(item => item.toLowerCase() === name.trim().toLowerCase())
  const set = (index: number, value: number) => {
    const gain = Math.max(-12, Math.min(12, value))
    if (index === 0) update({ preamp: gain, preset: 'Custom', eq: true })
    else update({ gains: profile.gains.map((v, i) => i === index - 1 ? gain : v), preset: 'Custom', eq: true })
  }
  function applyPreset(preset: string) {
    const saved = profile.savedEQ.find(item => item.name === preset)
    const gains = saved?.gains || presets[preset as keyof typeof presets]
    update({ preset, gains: [...gains], preamp: saved?.preamp ?? -Math.max(0, ...gains), eq: true })
  }
  const { amount, tone } = profile
  const points = profile.gains.map((db, i) => (i + 1.5) * 20 + ',' + (50 - db * 3.8)).join(' ')
  return <section className="panel eq" aria-label="Equalizer">
    <div className="panel-title"><SlidersVertical size={17} /><h2>Equalizer</h2>
      <button className="toggle" role="switch" aria-checked={profile.eq} aria-label="Equalizer enabled"
        data-tip={profile.eq ? 'Bypass EQ' : 'Enable EQ'} onClick={() => update({ eq: !profile.eq })}><span /></button>
      <Picker label="Equalizer preset" value={profile.preset} placeholder="Custom"
        items={options(names)} change={applyPreset} />
      <button aria-label="Save EQ preset" data-tip="Save EQ preset" aria-pressed={saving} onClick={() => {
        setName('')
        save(!saving)
      }}><Save /></button>
      <button data-tip="Fine adjustments" aria-label="Fine adjustments" aria-pressed={expanded}
        onClick={() => expand(!expanded)}><SlidersVertical /></button>
    </div>
    {saving && <form className="save-eq" onSubmit={e => {
      e.preventDefault()
      if (!name.trim() || duplicate) return
      const item = { name: name.trim(), gains: [...profile.gains], preamp: profile.preamp }
      update({ savedEQ: [...profile.savedEQ, item], preset: item.name })
      save(false)
    }}>
      <input autoFocus placeholder="Preset name" aria-label="Preset name" maxLength={32} value={name} onChange={e => setName(e.target.value)} />
      <button className="accent" disabled={!name.trim() || duplicate}>Save</button>
      {custom && <button type="button" aria-label="Delete saved preset" data-tip={'Delete ' + custom.name} onClick={() => {
        update({ savedEQ: profile.savedEQ.filter(item => item !== custom), preset: 'Custom' })
        save(false)
      }}><Trash2 /></button>}
      <button type="button" aria-label="Cancel preset" onClick={() => save(false)}><X /></button>
      {duplicate && <small role="status">Choose a different name.</small>}
    </form>}
    <div className={'sliders' + (profile.eq ? '' : ' bypass')}>
      <svg className="curve" viewBox="0 0 220 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0,50 H220" stroke="var(--quiet)" strokeDasharray="2 3" />
        <polygon points={'30,50 ' + points + ' 210,50'} fill="var(--accent)" opacity=".16" />
        <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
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
    <div className="tone-strip">
      <AudioLines aria-hidden="true" />
      <span>Sound</span>
      <Picker label="Sound filter" className="tone" value={tone} change={value => update({ tone: value as Tone })}
        items={Object.keys(colors).map(value => ({ value, label: value, detail: colors[value as Tone].hint }))} />
      <div className="volume">
        <input type="range" aria-label="Filter strength" min="0" max="100" value={amount} disabled={tone === 'Off'}
          aria-valuetext={amount + '%'} style={{ '--fill': amount + '%' } as CSSProperties}
          onChange={e => update({ amount: e.target.valueAsNumber })} />
        <output>{tone === 'Off' ? 'Dry' : amount + '%'}</output>
      </div>
      <button aria-label="Reset EQ and sound" data-tip="Reset EQ and sound" onClick={() => {
        applyPreset('Flat')
        update({ tone: 'Off', amount: 75 })
      }}><RotateCcw /></button>
    </div>
  </section>
})
