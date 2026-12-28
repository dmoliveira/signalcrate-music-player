import { trackContext } from './catalog'
import { useEffect, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownLeft, ChevronDown, ChevronUp, Heart, ListMusic, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { Hints } from './Controls'
import { Meter, TrackTitle } from './Display'
import { Progress } from './Progress'
import { Jacket } from './Jacket'
import { Backdrop } from './Materials'
import { nextVisual, type Profile } from './model'
import type { UpdateProfile, usePlayback } from './playback'
import { toggleFavorite } from './queue'
import { usePointer } from './cursor'

const width = 418
const compactHeight = 154
const expandedHeight = 260

export function usePopout(notify: (message: string) => void) {
  const [popup, setPopup] = useState<Window>()
  function open() {
    if (popup && !popup.closed) { popup.focus(); return }
    const win = window.open('', '_blank', 'popup=yes,width=' + width + ',height=' + compactHeight)
    if (!win) {
      notify('The mini player was blocked. Allow pop-ups for this site or use Compact player.')
      return
    }
    const doc = win.document
    doc.title = 'SignalCrate · Mini player'
    doc.documentElement.lang = document.documentElement.lang
    const base = doc.createElement('base')
    base.href = new URL('.', document.baseURI).href
    doc.head.append(base)
    for (const style of document.head.querySelectorAll('link[rel=stylesheet], style, link[rel=icon]')) {
      doc.head.append(style.cloneNode(true))
    }
    // One React tree owns the stream, source permissions and persisted listening position.
    win.addEventListener('pagehide', () => setPopup(current => current === win ? undefined : current), { once: true })
    setPopup(win)
  }
  useEffect(() => {
    if (!popup) return
    const close = () => { if (!popup.closed) popup.close() }
    window.addEventListener('pagehide', close)
    return () => {
      window.removeEventListener('pagehide', close)
      close()
    }
  }, [popup])
  return { popup, open, dock: () => { setPopup(undefined); window.focus() } }
}

export function MiniPlayer({ win, dock, playback, profile: p, update, motion }: {
  win: Window; dock: () => void; playback: ReturnType<typeof usePlayback>; profile: Profile
  update: UpdateProfile; motion: boolean
}) {
  const [wide, setWide] = useState(false)
  const [queue, showQueue] = useState(false)
  const cursors = usePointer(p.skin, p.themedCursor, motion, win)
  const { track, playing, buffering, cover, position, online, engine, index } = playback
  const favorite = !!track && p.favorites.includes(track.id)
  const next = index.get(p.requests[0] || p.remaining[0])
  const count = p.requests.length + p.remaining.length
  const upcoming = queue ? [...p.requests.slice(0, 20), ...p.remaining.slice(0, Math.max(0, 20 - p.requests.length))] : []
  const ready = !!track || !!p.lists.find(item => item.id === p.list)?.tracks.length || !!next
  const play = () => { if (ready) void playback.playPause(); else dock() }
  const mute = () => update({ muted: !p.muted })
  const resize = () => {
    const height = wide ? compactHeight : expandedHeight
    showQueue(false)
    setWide(!wide)
    win.resizeBy(0, height - win.innerHeight)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (!e.repeat && playback.regionKey(e.key)) { e.preventDefault(); return }
      if ((e.target as Element)?.closest?.('button,input')) return
      if (e.code === 'Space') { e.preventDefault(); play() }
      if (e.key === 'ArrowRight') playback.seek(position + 5)
      if (e.key === 'ArrowLeft') playback.seek(position - 5)
      if (e.key.toLowerCase() === 'm') mute()
      if (e.key.toLowerCase() === 'n') playback.step(1)
      if (e.key.toLowerCase() === 'p') playback.step(-1)
    }
    win.addEventListener('keydown', key)
    return () => win.removeEventListener('keydown', key)
  })
  const sizeLabel = wide ? 'Compress mini player' : 'Expand mini player'
  if (win.closed) return null
  return createPortal(<main style={cursors} className={'popout' + (wide ? ' expanded' : '') + (wide && queue && !online ? ' queued' : '')} data-skin={p.skin}
    data-motion={motion} data-cursor={p.themedCursor} data-finish={p.finish}>
    {p.finish === 'Glass' && <Backdrop />}
    <Hints doc={win.document} />
    <section className={'panel player' + (playing ? ' on-air' : '')} aria-label="Mini player">
      <div className="screen">
        <button className="art" aria-label="Return to player" data-tip="Return to player" onClick={dock}>
          <Jacket key={track?.id} path={p.illustrated ? track?.path : undefined} cover={cover} />
        </button>
        <div className="track-info">
          <div className="track-top">
            <TrackTitle title={track?.title || 'SignalCrate'} />
            {!online && <button aria-label="Favorite current track" data-tip="Favorite current track" aria-pressed={favorite}
              disabled={!track} onClick={() => track && update(prev => toggleFavorite(prev, track.id))}>
              <Heart fill={favorite ? 'currentColor' : 'none'} />
            </button>}
            <button aria-label={sizeLabel} data-tip={sizeLabel} onClick={resize}>{wide ? <ChevronUp /> : <ChevronDown />}</button>
            <button aria-label="Dock player" data-tip="Dock player" onClick={dock}><ArrowDownLeft /></button>
          </div>
          <span className="source">{online?.problem || (buffering ? 'Buffering…' : track ? trackContext(track) : 'Choose a track in the main player')}</span>
          {wide && (!queue || online) && <button className="visual" aria-label="Switch visualizer" onClick={() => update({ visual: nextVisual(p.visual) })}>
            <Meter player={engine.current} analyzer={playing && !online?.direct ? engine.current?.analyzer : undefined} visual={p.visual} skin={p.skin} motion={motion} />
          </button>}
        </div>
      </div>
      {wide && queue && !online && <div className="quick-queue" role="group" aria-label="Upcoming tracks">
        {upcoming.map((id, i) => <button key={id} onClick={() => {
          void playback.play(id, 'queue')
          showQueue(false)
        }}><span>{String(i + 1).padStart(2, '0')}</span><strong>{index.get(id)?.title}</strong><Play /></button>)}
        {!count && <small>End of queue</small>}
      </div>}
      <Progress profile={p} playback={playback} update={update} />
      <div className="controls">
        <button aria-label="Previous" disabled={online ? !playback.stationStep : !track} onClick={() => playback.step(-1)}><SkipBack fill="currentColor" /></button>
        <button className="play" aria-label={playing ? 'Pause' : ready ? 'Play' : 'Choose music'} onClick={play}>
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <button aria-label="Next" disabled={online ? !playback.stationStep : !next && p.repeat !== 'All'} onClick={() => playback.step(1)}><SkipForward fill="currentColor" /></button>
        <div className="volume">
          <button aria-label={p.muted ? 'Unmute' : 'Mute'} onClick={mute}>{p.muted ? <VolumeX /> : <Volume2 />}</button>
          <input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={p.muted ? 0 : p.volume}
            style={{ '--fill': (p.muted ? 0 : p.volume * 100) + '%' } as CSSProperties}
            aria-valuetext={p.muted ? 'Muted' : Math.round(p.volume * 100) + '%'}
            onChange={e => update({ volume: e.target.valueAsNumber, muted: false })} />
        </div>
      </div>
      {wide && online && <button className="upcoming" disabled={!playback.stationStep} onClick={() => playback.step(1)}>
        <ListMusic />{playback.stationStep ? 'Next stream · ' + playback.stationStep.name : 'No more saved streams'}</button>}
      {wide && !online && <button className="upcoming" aria-label="Mini queue" aria-expanded={queue}
        data-tip={queue ? 'Back to visualizer' : 'Show up to 20 upcoming tracks'} onClick={() => showQueue(!queue)}>
        <ListMusic /><span>Up next · {count}</span><strong>{queue ? 'Back to visualizer' : next?.title || 'End of queue'}</strong>
      </button>}
    </section>
  </main>, win.document.body)
}
