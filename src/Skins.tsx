import { Check, Play, SkipBack, SkipForward } from 'lucide-react'
import { finishes, skins, visuals, type Visual, type Motion, type Profile } from './model'
import type { UpdateProfile } from './playback'
import { Picker, options } from './Controls'

export function SkinGallery({ profile: p, update }: { profile: Profile; update: UpdateProfile }) {
  return <>
    <div className="category">Material</div>
    <div className="finishes" role="group" aria-label="Material">
      {finishes.map(finish => <button key={finish} aria-label={finish === 'Glass' ? 'Liquid glass' : finish}
        aria-pressed={p.finish === finish} data-finish={finish} onClick={() => update({ finish })}>
        <i aria-hidden="true">{p.finish === finish && <Check />}</i>
        <span>{finish === 'Glass' ? 'Liquid glass' : finish}</span>
      </button>)}
    </div>
    <div className="category">Skin</div>
    <div className="skin-gallery">
      {skins.map(skin => <button key={skin} className="skin-card" data-skin={skin}
        aria-pressed={p.skin === skin} onClick={() => update({ skin })}>
        <span className="miniature" aria-hidden="true">
          <span className="mini-meter">{[4, 7, 9, 6, 3, 5, 8, 5, 4, 6, 7, 4, 3, 5, 4, 2].map((level, i) =>
            <i key={i} style={{ height: level * 10 + '%', animationDelay: -i * .17 + 's' }} />)}</span>
          <span className="mini-transport"><SkipBack /><Play fill="currentColor" /><SkipForward /></span>
        </span>
        <span>{skin}{p.skin === skin && <Check />}</span>
      </button>)}
    </div>
    <div className="cache-setting">Visualizer
      <Picker label="Visualizer" value={p.visual} change={value => update({ visual: value as Visual })}
        items={options(visuals)} />
    </div>
    <div className="cache-setting">Animations
      <Picker label="Animations" value={p.animations} change={value => update({ animations: value as Motion })}
        items={[{ value: 'system', label: 'Follow system' }, { value: 'always', label: 'Always on' }, { value: 'off', label: 'Off' }]} />
    </div>
    <label className="cache-setting">Illustrated covers
      <input type="checkbox" checked={p.illustrated} onChange={event => update({ illustrated: event.target.checked })} />
    </label>
    <label className="cache-setting">Button sounds
      <input type="checkbox" checked={p.taps} data-sound="taps" onChange={event => update({ taps: event.target.checked })} />
    </label>
    <label className="cache-setting">Themed cursor
      <input type="checkbox" checked={p.themedCursor} onChange={event => update({ themedCursor: event.target.checked })} />
    </label>
  </>
}
