import { Pause, Play, Repeat2 } from 'lucide-react'
import { Timeline } from './Display'
import { formatTime, type Skin } from './model'
import type { usePlayback } from './playback'
import { minimumRegion } from './section'

function stamp(time?: number) {
  if (time === undefined) return '—'
  const tenths = Math.round(time * 10)
  return formatTime(tenths / 10) + '.' + tenths % 10
}

export function LoopControls({ playback, skin }: { playback: ReturnType<typeof usePlayback>; skin: Skin }) {
  const { duration, playing, position, region, mark } = playback
  return <section className="loop-panel" aria-label="A–B loop">
    <div className="loop-heading">
      <h3><Repeat2 />Loop a section</h3>
      <button className="outline" disabled={!region} onClick={() => mark('clear')}>Clear loop</button>
    </div>
    <div className="progress">
      <button aria-label={playing ? 'Pause track' : 'Play track'} onClick={() => void playback.playPause()}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <Timeline key={playback.track?.id} label="Loop position" region={region} buffered={playback.buffered}
        duration={duration} peaks={playback.peaks} skin={skin} position={position} seek={playback.seek} />
      <time>{stamp(position)}</time>
    </div>
    <div className="loop-marks">
      <button className="outline" aria-label="Set loop start" disabled={duration - position < minimumRegion}
        aria-pressed={!!region} onClick={() => mark('A')}><b>A</b>{region ? stamp(region.start) : 'Start here'}</button>
      <button className="outline" aria-label="Set loop end" disabled={!region || (!region.end && position - region.start < minimumRegion)}
        aria-pressed={!!region?.end} onClick={() => mark('B')}><b>B</b>{region?.end ? stamp(region.end) : 'End here'}</button>
    </div>
    <p role="status">{region?.end ? 'Repeating ' + (region.end - region.start).toFixed(1) + ' seconds. Seek outside the loop to exit.'
      : region ? 'Move at least half a second ahead, then set B.' : 'Mark A and B here, or use [ and ] on the player.'}</p>
  </section>
}
