import { trackContext } from './catalog'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  AudioLines, Layers, CassetteTape, ChartNoAxesColumn, Disc3, EyeOff, Gem, Heart, MountainSnow, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack,
  SkipForward, Volume2, VolumeX, X
} from 'lucide-react'
import type { Profile } from './model'
import { toggleFavorite, toggleShuffle } from './queue'
import type { UpdateProfile, usePlayback } from './playback'
import { watchSize } from './resize'
import { Backdrop } from './Materials'
import { Meter } from './Display'
import { Progress } from './Progress'
import { Jacket } from './Jacket'
import { TapeDeck } from './TapeDeck'

const views = { Vinyl: Disc3, Spectrum: ChartNoAxesColumn, Ribbon: AudioLines, Prism: Gem, Aurora: MountainSnow, Tape: CassetteTape, Cascade: Layers }

// The ring samples the existing analyser. Only the open room has a running animation loop.
function Halo({ analyzer, skin }: { analyzer?: AnalyserNode; skin: Profile['skin'] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const colors = getComputedStyle(canvas)
    const accent = colors.getPropertyValue('--accent')
    const highlight = colors.getPropertyValue('--highlight')
    const bands = 64
    const level = new Float32Array(bands)
    const bins = new Uint8Array(analyzer?.frequencyBinCount ?? 1024)
    const hz = analyzer ? analyzer.context.sampleRate / analyzer.fftSize : 24
    const edge = Array.from({ length: bands + 1 }, (_, i) =>
      Math.min(bins.length - 1, Math.round(40 * 360 ** (i / bands) / hz)))
    let frame = 0
    let last = 0
    function draw(now: number) {
      const scale = canvas.width / 1000
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, 1000, 1000)
      ctx.translate(500, 500)
      const fall = Math.min(.25, (now - last) * .002)
      last = now
      if (analyzer) analyzer.getByteFrequencyData(bins)
      const gradient = ctx.createLinearGradient(0, -500, 0, 500)
      gradient.addColorStop(0, highlight)
      gradient.addColorStop(.7, accent)
      ctx.strokeStyle = gradient
      ctx.lineWidth = 8
      ctx.lineCap = 'round'
      ctx.beginPath()
      for (let i = 0; i < bands; i++) {
        let peak = bins[edge[i]]
        for (let k = edge[i] + 1; k < edge[i + 1]; k++) peak = Math.max(peak, bins[k])
        level[i] = Math.max(peak / 255, level[i] - fall)
        const angle = (i + .5) / bands * Math.PI
        const x = Math.sin(angle)
        const y = Math.cos(angle)
        const radius = 395 + 90 * level[i] ** 2 + (i % 4 === 0 ? 5 : 0)
        for (const side of [-1, 1]) {
          ctx.moveTo(side * 390 * x, 390 * y)
          ctx.lineTo(side * radius * x, radius * y)
        }
      }
      ctx.stroke()
      if (analyzer) frame = requestAnimationFrame(draw)
    }
    const stop = watchSize(canvas, () => {
      cancelAnimationFrame(frame)
      canvas.width = canvas.height = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2))
      draw(performance.now())
    })
    return () => { stop(); cancelAnimationFrame(frame) }
  }, [analyzer, skin])
  return <canvas ref={ref} aria-hidden="true" />
}

function Needle({ progress, playing }: { progress: number; playing: boolean }) {
  // The stylus follows the groove from the outer edge towards the label.
  return <svg className="needle" viewBox="0 0 500 500" aria-hidden="true">
    <defs>
      <linearGradient id="brushed" x1="0" x2="1">
        <stop offset="0" stopColor="#454955" /><stop offset=".35" stopColor="#f5f9ff" />
        <stop offset=".64" stopColor="#949da7" /><stop offset="1" stopColor="#363e4a" />
      </linearGradient>
    </defs>
    <g style={{ transformOrigin: '438px 64px', transform: 'rotate(' + (playing ? -6 + progress * 16 : -18) + 'deg)' }}>
      <rect x="422" y="8" width="32" height="42" rx="5" fill="url(#brushed)" />
      <path d="M438,38 V225 Q438,247 423,260 L405,279" stroke="#0c0e12" strokeWidth="13" fill="none" />
      <path d="M438,38 V225 Q438,247 423,260 L405,279" stroke="url(#brushed)" strokeWidth="10" fill="none" />
      <g transform="translate(403 280) rotate(42)">
        <rect x="-12" y="-17" width="24" height="38" rx="4" fill="#222830" stroke="#8893a4" strokeWidth="2" />
        <rect x="-9" y="8" width="18" height="15" rx="2" fill="var(--accent)" />
        <circle r="3" cy="-6" fill="#bcc1c4" />
      </g>
    </g>
    <circle cx="438" cy="64" r="34" fill="#171b21" stroke="#636973" strokeWidth="2" />
    <circle cx="438" cy="64" r="26" fill="url(#brushed)" />
    <circle cx="438" cy="64" r="17" fill="#191d26" />
    <circle cx="438" cy="64" r="6" fill="#747f8d" />
  </svg>
}

export function ListeningRoom({ profile: p, update, playback, motion, close }: {
  profile: Profile; update: UpdateProfile; playback: ReturnType<typeof usePlayback>; motion: boolean; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const panorama = p.roomMode === 'Aurora' || p.roomMode === 'Cascade' ? p.roomMode : undefined
  const [quiet, setQuiet] = useState(false)
  function showControls(show: boolean) {
    setQuiet(!show)
    dialog.current?.focus({ preventScroll: true })
  }
  const { track, cover, engine, playing, duration, position, online, buffering, index } = playback
  const analyzer = playing && motion && !online?.direct ? engine.current?.analyzer : undefined
  const next = online ? playback.stationStep && { title: playback.stationStep.name } : index.get(p.requests[0] || p.remaining[0])
  const favorite = !!track && p.favorites.includes(track.id)
  const art = { cover, path: p.illustrated ? track?.path : undefined }
  useEffect(() => {
    const target = dialog.current!
    target.showModal()
    target.focus()
    return () => target.close()
  }, [])
  if (!track) return null
  return <dialog ref={dialog} className={'room' + (playing ? ' on-air' : '') + (panorama ? ' panorama' : '')}
    aria-label="Listening room" onCancel={event => {
      if (quiet) { event.preventDefault(); showControls(true) }
      else close()
    }}
    onKeyDown={e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (!e.repeat && playback.regionKey(e.key)) { e.preventDefault(); return }
      if ((e.target as Element).matches('input')) return
      if (e.key.toLowerCase() === 'v' && !e.repeat) { e.stopPropagation(); close() }
      else if (panorama && e.key.toLowerCase() === 'h' && !e.repeat) { e.preventDefault(); showControls(quiet) }
      else if (e.code === 'Space' && e.target === dialog.current) { e.preventDefault(); void playback.playPause() }
      else if (e.key === 'ArrowRight') playback.seek(position + 5)
      else if (e.key === 'ArrowLeft') playback.seek(position - 5)
    }}>
    {panorama ? <div className="aurora-sky">
      <Meter analyzer={analyzer} skin={p.skin} motion={motion} visual={panorama} panorama />
    </div> : <>
      {p.finish === 'Glass' && <Backdrop />}
      <Jacket className="room-light" {...art} />
    </>}
    {quiet && <button className="show-controls" aria-label="Show controls" onClick={() => showControls(true)}>
      <span>Show controls · H</span>
    </button>}
    <div className="room-layout" hidden={quiet}>
      <div className="room-header">
        <span className="room-wordmark"><Disc3 />SignalCrate</span>
        <div className="room-views" aria-label="Room visualizer" role="group">
          {(Object.keys(views) as Profile['roomMode'][]).map(mode => {
            const Icon = views[mode]
            return <button key={mode} aria-label={mode} data-tip={mode} aria-pressed={p.roomMode === mode}
              onClick={() => update({ roomMode: mode })}><Icon /><span>{mode}</span></button>
          })}
        </div>
        <div className="room-actions">
          {panorama && <button className="leave" aria-label="Hide controls" data-tip="Hide controls · H"
            onClick={() => showControls(false)}><EyeOff /></button>}
          <button className="leave" aria-label="Close listening room" data-tip="Close · Esc" onClick={close}><X /></button>
        </div>
      </div>
      <div className="room-stage">
        {p.roomMode === 'Tape' ? <TapeDeck playback={playback} motion={motion} /> : !panorama && <div className="turntable" key={p.roomMode}>
          {p.roomMode === 'Vinyl' ? <>
            <Halo analyzer={analyzer} skin={p.skin} />
            <div className="record">
              <div className="label" style={{ animationDuration: 12 / p.rate + 's' }}><Jacket {...art} /></div>
            </div>
            <Needle progress={duration ? Math.min(1, position / duration) : 0} playing={playing} />
          </> : <div className="room-scope player">
            <Jacket {...art} />
            <Meter analyzer={analyzer} skin={p.skin} visual={p.roomMode} motion={motion} />
          </div>}
        </div>}
        <div className="room-info">
          {panorama && <Jacket className="sky-cover" {...art} />}
          <div className="room-state"><i />{online?.problem ? 'Stream offline' : buffering ? 'Buffering' : playing ? 'Now playing' : 'Paused'}
            {!online && <button aria-label="Favorite current track" aria-pressed={favorite}
              onClick={() => update(prev => toggleFavorite(prev, track.id))}><Heart fill={favorite ? 'currentColor' : 'none'} /></button>}
          </div>
          <h2 key={track.id} data-tip={track.title}>{track.title}</h2>
          <div className="room-artist">{trackContext(track)}</div>
          <Progress profile={p} playback={playback} update={update} />
          <div className="controls">
            <button disabled={!!online} aria-label="Shuffle" aria-pressed={p.shuffle} onClick={() => update(toggleShuffle)}><Shuffle /></button>
            <button disabled={!!online && !next} aria-label="Previous" onClick={() => playback.step(-1)}><SkipBack fill="currentColor" /></button>
            <button className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => void playback.playPause()}>
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <button aria-label="Next" disabled={online ? !next : !next && p.repeat !== 'All'} onClick={() => playback.step(1)}><SkipForward fill="currentColor" /></button>
            <button disabled={!!online} aria-label={'Repeat: ' + p.repeat} aria-pressed={p.repeat !== 'Off'}
              onClick={() => update({ repeat: p.repeat === 'Off' ? 'All' : p.repeat === 'All' ? 'One' : 'Off' })}>
              {p.repeat === 'One' ? <Repeat1 /> : <Repeat />}
            </button>
          </div>
          <div className="volume">
            <button aria-label={p.muted ? 'Unmute' : 'Mute'} onClick={() => update({ muted: !p.muted })}>
              {p.muted ? <VolumeX /> : <Volume2 />}
            </button>
            <input aria-label="Volume" type="range" min="0" max="1" step=".01" value={p.muted ? 0 : p.volume}
              style={{ '--fill': (p.muted ? 0 : p.volume * 100) + '%' } as CSSProperties}
              onChange={event => update({ volume: event.target.valueAsNumber, muted: false })} />
          </div>
        </div>
      </div>
      <div className="room-footer">
        {online?.direct ? <span>Direct playback</span> : <span>{p.eq ? p.preset : 'EQ off'}{p.tone !== 'Off' && ' · ' + p.tone + ' ' + p.amount + '%'}{p.ambience && ' · ' + p.space}</span>}
        <button disabled={!next} onClick={() => playback.step(1)}>
          <span>{online ? 'Next stream' : 'Up next'}</span><strong>{next?.title || (online ? 'No more saved streams' : 'End of queue')}</strong><SkipForward />
        </button>
      </div>
    </div>
  </dialog>
}
