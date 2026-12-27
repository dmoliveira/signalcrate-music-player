import { memo, useEffect, useId, useLayoutEffect, useRef } from 'react'
import type { Player } from './audio'
import type { usePlayback } from './playback'
import { needleAngle, reels, vuLevel } from './tape'
import './tape.css'

// The face stays static. Only the two needle transforms change during playback.
const Face = memo(function Face({ channel }: { channel: string }) {
  const marks = [-20, -10, -5, -3, 0, 1, 2, 3]
  const angle = (db: number) => needleAngle(10 ** ((db - 3) / 20))
  return <svg viewBox="0 0 280 132" aria-hidden="true">
    <g transform="translate(140 147)" fill="#382511">
      {Array.from({ length: 53 }, (_, i) => <path key={i} transform={'rotate(' + (i * 2 - 52) + ')'}
        stroke={i * 2 - 52 >= angle(0) ? '#c83410' : 'currentColor'} strokeWidth="1.3" d="M0 -112 v5" />)}
      {marks.map(db => <g key={db} transform={'rotate(' + angle(db) + ')'} fill={db > 0 ? '#b3290a' : 'currentColor'}>
        <path d="M-1.2 -112 h2.4 v13 h-2.4z" />
        {(db <= 0 || db === 3) && <text textAnchor="middle" y="-116" fontSize="14" fontWeight="780">{db > 0 ? '+' + db : db}</text>}
      </g>)}
      <path d="M-87  -68A111 111 0 0 1 41 -103" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M41 -103A111 111 0 0 1 87 -68" fill="none" stroke="#c83410" strokeWidth="5" />
      <path d="M-73 -57A93 93 0 0 1 73 -57" fill="none" stroke="currentColor" strokeWidth=".9" />
      <text y="-52" fontSize="25" fontWeight="850" textAnchor="middle">VU</text>
      <text x="-112" y="-33" fontSize="16" fontWeight="850">{channel}</text>
      <text x="68" y="-33" fontSize="10" letterSpacing="2" fontWeight="700">LEVEL</text>
      <g className="vu-arm" transform="rotate(-52)">
        <path d="M-2 0L-.8 -123H.8L2 0Z" fill="#160f0a" /><path d="M-.8 -123H.8V-97H-.8Z" fill="#c03a13" />
      </g>
      <path d="M-39 0a39 32 0 0 1 78 0" fill="#251f1a" stroke="#856b45" strokeWidth="3" />
    </g>
  </svg>
})

export function TapeMeters({ player }: { player?: Player | null }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const host = ref.current!
    const win = host.ownerDocument.defaultView
    if (!win || win.closed) return
    const arms = host.querySelectorAll<SVGGElement>('.vu-arm')
    if (!player) {
      for (const arm of arms) arm.setAttribute('transform', 'rotate(-52)')
      return
    }
    const { meters, close } = player.stereo()
    const buffers = meters.map(node => new Float32Array(node.fftSize))
    const levels = [0, 0]
    let frame = 0, last = 0
    const draw = (now: number) => {
      if (!host.isConnected || win.closed) return
      frame = win.requestAnimationFrame(draw)
      if (now - last < 30) return
      const dt = Math.min(.1, (now - last) / 1000)
      last = now
      meters.forEach((node, i) => {
        node.getFloatTimeDomainData(buffers[i])
        levels[i] = vuLevel(buffers[i], levels[i], dt)
        const next = 'rotate(' + needleAngle(levels[i]).toFixed(1) + ')'
        if (arms[i].getAttribute('transform') !== next) arms[i].setAttribute('transform', next)
      })
    }
    frame = win.requestAnimationFrame(draw)
    return () => { close(); if (!win.closed) win.cancelAnimationFrame(frame) }
  }, [player])
  return <span className="meter tape-meters" ref={ref} data-visual="Tape" aria-hidden="true">
    <Face channel="L" /><Face channel="R" />
  </span>
}

const ticks = Array.from({ length: 31 }, (_, i) => i)
const spokes = [0,60,120,180,240,300]
const shell = ['#4a525d', '#191d26', '#282d36', '#111419']
const steel = ['#9ca7b1', '#f6f7f6', '#566170', '#e3ebee']
const paper = ['#fffdf3', '#faf1d5', '#dccca9']
const reflection = ['#ffffff2c', '#ffffff00', '#ffffff01', '#ffffff1c', '#ffffff04']

const Cassette = memo(function Cassette({ title, active }: { title: string; active: boolean }) {
  const id = useId()
  const paint = (key: string) => 'url(#' + id + key + ')'
  return <svg className="cassette" viewBox="0 0 620 390" aria-hidden="true">
    <defs>
      {Object.entries({ shell, steel, paper, reflection }).map(([key, colors]) =>
        <linearGradient key={key} id={id + key} x1="0" y1="0" x2={key === 'shell' ? '.1' : '.78'} y2="1">
          {colors.map((color, i) => <stop key={i} stopColor={color} offset={i / (colors.length - 1)} />)}
        </linearGradient>)}
      <radialGradient id={id + 'pack'}>
        <stop offset=".4" stopColor="#100c0d" /><stop offset=".62" stopColor="#52301f" />
        <stop offset=".83" stopColor="#281912" /><stop offset=".97" stopColor="#573827" />
        <stop offset="1" stopColor="#181210" />
      </radialGradient>
      <pattern id={id + 'hatch'} width="4" height="5" patternUnits="userSpaceOnUse">
        <path d="M0 0H4" stroke="#0007" strokeWidth="3"/><path d="M0 2H4" stroke="#fff2" />
      </pattern>
      <clipPath id={id + 'name'}><rect x="100" y="39" width="395" height="35" /></clipPath>
      <clipPath id={id + 'label'}><rect x="40" y="34" width="540" height="260" rx="16" /></clipPath>
      <clipPath id={id + 'window'}><rect x="96" y="112" width="428" height="126" rx="61" /></clipPath>
    </defs>
    <rect x="5" y="7" width="610" height="378" fill="#06070c" stroke="#88929c" strokeWidth="1.2" rx="24" />
    <rect x="7" y="6" width="606" height="371" fill={paint('shell')} stroke="#707b86" strokeWidth="1.8" rx="22" />
    <rect x="12" y="12" width="596" height="355" fill={paint('hatch')} rx="17" />
    <rect x="33" y="27" width="554" height="274" fill="#16191d" stroke="#ffffff40" strokeWidth="2" rx="21" />
    <g clipPath={paint('label')}>
      <rect x="40" y="34" width="540" height="260" fill={paint('paper')} />
      <rect x="40" y="88" width="540" height="210" fill="#1c242e" />
      <path d="M35 212H585V296H35Z" fill="var(--accent)" />
      <path d="M35 194H585V207H35Z" fill="var(--highlight)" />
      {[0,1,2].map(i => <path key={i} transform={'translate(0 ' + (i * 12) + ')'}
        d="M35 175H585" stroke="var(--accent)" opacity={.28 + .24 * i} strokeWidth="5" />)}
      <path d="M438 300l45-60h12l-45 60zm19 0l45-60h7l-45 60zm19 0l45-60h3l-45 60z" fill="var(--ink)" />
      <rect x="52" y="44" width="33" height="33" rx="5" fill="#171921" />
      <g fontWeight="850">
        <text x="60" y="69" fill="#fff7e1" fontSize="23">A</text>
        <path d="M100 74H497" stroke="#423423" strokeWidth=".8" />
        <text x="104" y="67" clipPath={paint('name')} fontStyle="italic" fontSize="23" fill="#1b212c">
          {Array.from(title).length > 25 ? Array.from(title).slice(0, 24).join('') + '…' : title}
        </text>
        <text x="513" y="70" fontSize="30" fill="#171921" letterSpacing="-1">90</text>
        <text x="57" y="278" letterSpacing="-1.2" fontSize="25" fill="var(--ink)">SignalCrate</text>
        <text x="218" y="276" fontSize="12" letterSpacing="2" fill="var(--ink)">HIGH BIAS · TYPE II</text>
        <text x="522" y="278" fontSize="19" fontWeight="900" fill="var(--ink)">SC</text>
      </g>
    </g>
    <rect x="88" y="104" width="444" height="142" rx="69" fill="#12141b" stroke="#7a8996" strokeWidth="2" />
    <g clipPath={paint('window')}>
      <rect x="96" y="112" width="428" height="126" rx="61" fill="#090b12" />
      <path d="M180 176H436" stroke="#46505b" strokeWidth="105" />
      {[179,441].map(x => <g key={x} transform={'translate(' + x + ' 175)'}>
        <g className="tape-pack">
          <circle r="91" fill={paint('pack')} stroke="#090a10" strokeWidth="3" />
          {ticks.slice(0, 28).map(i => <circle key={i} r={44 + i * 1.64} stroke={i % 2 ? '#09030480' : '#fec18030'} fill="none" />)}
        </g>
        <circle r="43" fill="#171519" stroke="#513f2e" strokeWidth="3" />
        <circle r="38" fill={paint('steel')} />
        <circle r="32" fill="#f2ecde" stroke="#706b60" strokeWidth="1.5" />
        <circle r="23" fill="#0d1117" />
        <g className="cassette-hub">
          {spokes.map(angle => <g key={angle} transform={'rotate(' + angle + ')'}>
            <rect x="-4.5" y="-26" width="9" height="12" fill="#f1eddf" rx="2" />
            <circle cx="14" cy="-24" r="3.4" fill="#464645" />
          </g>)}
        </g>
        <circle r="10" fill={paint('steel')} /><circle r="6" fill="#181b22" />
      </g>)}
      <path d="M226 127H394M226 222H394" stroke="#1d1a1c" strokeWidth="10" />
      {ticks.map(i => <path key={i} d={'M' + (235 + i*5) + ' 171v' + (i%5 ? 6 : 15)} stroke="#f9f2d6" strokeWidth={i%5 ? 1 : 2} />)}
      <rect x="96" y="112" width="428" height="126" rx="61" fill={paint('reflection')} stroke="#050709a3" strokeWidth="14" />
    </g>
    <path d="M110 379L135 310Q136 304 143 304H477Q484 304 485 310L510 379Z" stroke="#798189" strokeWidth="1.6" fill={paint('shell')} />
    {[[175,350,14],[445,350,14],[232,342,11],[388,342,11]].map(([x,y,r]) =>
      <g key={x}><circle cx={x} cy={y} r={r+3} fill="#0b0f17" stroke="#ffffff40" />
        <circle cx={x} cy={y} r={r-2} fill="#06080b" stroke="#000" strokeWidth="5" /></g>)}
    <rect x="257" y="332" width="106" height="27" rx="5" fill="#080a0e" stroke="#59606a" />
    <circle cx="273" cy="345" r="4" fill={active ? 'var(--accent)' : '#716654'} />
    <text x="289" y="350" fill="#e1e4e7" fontSize="13" letterSpacing="2" fontWeight="760">{active ? 'PLAY' : 'STOP'}</text>
    {[[27,27],[593,27],[27,355],[593,355],[310,315]].map(([x,y],i) => <g key={i} transform={'translate('+x+' '+y+')'}>
      <circle r="10" fill="#0a0b10" /><circle cy="-1" r="7.6" fill={paint('steel')} />
      <path d="M-5 0H5M0 -5V5" stroke="#242930" strokeWidth="2.5" transform={'rotate(' + i*27 + ')'} />
    </g>)}
    <rect x="10" y="9" width="600" height="364" fill={paint('reflection')} rx="20" opacity=".58" />
  </svg>
})

export function TapeDeck({ playback, motion }: { playback: ReturnType<typeof usePlayback>; motion: boolean }) {
  const { track, playing, buffering, engine, online, clock, duration, position } = playback
  const host = useRef<HTMLDivElement>(null)
  const now = useRef(clock)
  const running = playing && !buffering
  useLayoutEffect(() => { now.current = clock })
  const fixed = running && motion ? undefined : position
  useLayoutEffect(() => {
    const packs = host.current!.querySelectorAll<SVGGElement>('.tape-pack')
    const hubs = host.current!.querySelectorAll<SVGGElement>('.cassette-hub')
    let frame = 0, last = -Infinity
    function draw(time: number) {
      if (fixed === undefined) frame = requestAnimationFrame(draw)
      if (time - last < 30) return
      last = time
      const tape = reels(fixed ?? now.current(), duration)
      packs[0].setAttribute('transform', 'scale(' + tape.left / 91 + ')')
      packs[1].setAttribute('transform', 'scale(' + tape.right / 91 + ')')
      hubs[0].setAttribute('transform', 'rotate(' + (motion ? tape.supply : 0) + ')')
      hubs[1].setAttribute('transform', 'rotate(' + (motion ? tape.takeup : 0) + ')')
    }
    draw(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [fixed, duration, motion, track?.id])
  return <div ref={host} className="tape-deck" aria-hidden="true">
    <Cassette title={track?.title || 'SignalCrate'} active={running} />
    <TapeMeters player={motion && running && !online?.direct ? engine.current : undefined} />
  </div>
}
