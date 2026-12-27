import { Check, Play, SkipBack, SkipForward } from 'lucide-react'
import { skins, type Motion, type Profile } from './model'
import type { UpdateProfile } from './playback'
import { Picker } from './Controls'

export function SkinGallery({ profile: p, update }: { profile: Profile; update: UpdateProfile }) {
  return <>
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
      <Picker label="Visualizer" value={p.ribbon ? 'ribbon' : 'bars'} change={value => update({ ribbon: value === 'ribbon' })}
        items={[{ value: 'bars', label: 'Spectrum' }, { value: 'ribbon', label: 'Ribbon' }]} />
    </div>
    <div className="cache-setting">Animations
      <Picker label="Animations" value={p.animations} change={value => update({ animations: value as Motion })}
        items={[{ value: 'system', label: 'Follow system' }, { value: 'always', label: 'Always on' }, { value: 'off', label: 'Off' }]} />
    </div>
    <label className="cache-setting">Themed cursor
      <input type="checkbox" checked={p.themedCursor} onChange={event => update({ themedCursor: event.target.checked })} />
    </label>
  </>
}
