import { memo, useId } from 'react'
import type { Collection } from './browse'

// Small, repeatable illustrations for folders and mixes. No reads of album art over SMB.
const colors = [
  ['#092339', '#008a9f', '#63f8db', '#fff4bc'],
  ['#1b104c', '#6346ce', '#e190ff', '#fff3ce'],
  ['#420f2a', '#d63460', '#ff966d', '#ffedb8'],
  ['#09194d', '#204bab', '#2aceff', '#dbfeff'],
  ['#360e36', '#df5861', '#ffa64a', '#fff1c7'],
  ['#101d2c', '#2e6983', '#a8cbf3', '#e4ffc4'],
  ['#123836', '#178873', '#c4e657', '#ffebbc'],
  ['#30103d', '#9271f5', '#f27fc3', '#ffddf2']
]
const featured = { fresh: 0, recent: 1, favorites: 2 }
const points = Array.from({ length: 36 }, (_, i) => i)
function seedOf(key: string) {
  let value = 37
  for (let i = 0; i < key.length; i++) value = Math.imul(value ^ key.charCodeAt(i), 16777619)
  return value >>> 0
}

export const Sleeve = memo(function Sleeve({ kind, name }: { kind: Collection['kind']; name: string }) {
  const id = useId()
  const special = kind !== 'folder' && kind !== 'playlist'
  const seed = seedOf(name)
  const motif = special ? featured[kind] : (seed >>> 11) % 5
  const [ink, mid, light, sun] = colors[special ? featured[kind] : (seed >>> 29) % colors.length]
  const x = special ? 157 : 93 + (seed % 38)
  return <svg aria-hidden="true" className="sleeve" viewBox="0 0 220 180" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id={id + 'sky'} x2=".2" y2="1">
        <stop stopColor={ink} /><stop offset=".54" stopColor={mid} />
        <stop offset=".81" stopColor={light} /><stop offset="1" stopColor={sun} />
      </linearGradient>
      <linearGradient id={id + 'wave'} x1="0" y1="1" x2=".92" y2=".08">
        <stop stopColor={ink} /><stop offset=".49" stopColor={mid} /><stop offset="1" stopColor={light} />
      </linearGradient>
      <radialGradient id={id + 'orb'} cx=".72" cy=".2" r=".87">
        <stop stopColor={sun} /><stop offset=".28" stopColor={light} />
        <stop offset=".74" stopColor={mid} /><stop offset="1" stopColor={ink} />
      </radialGradient>
      <radialGradient id={id + 'halo'}>
        <stop stopColor={light} /><stop offset="1" stopColor={light} stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="220" height="180" fill={'url(#' + id + 'sky)'} />
    <circle cx={x} cy="74" r="100" opacity=".8" fill={'url(#' + id + 'halo)'} />
    {points.map(i => <circle key={i} cx={(i * 61 + seed) % 220} cy={(i * i * 23 + seed) % 103}
      r={i % 5 ? '.52' : '1'} fill="#fff" opacity={(i % 6 + 3) / 9} />)}
    {motif === 0 && <>
      <circle cx={x} cy="78" r="34" fill={sun} />
      {[39, 45, 54].map(r => <circle key={r} cx={x} cy="78" r={r} fill="none" stroke={sun} strokeWidth=".5" opacity=".44" />)}
      <path d="M0 86L22 77 26 79 61 58 83 74 93 72 123 88 165 100 191 77 198 79 220 66V180H0Z" fill={mid} opacity=".7" />
      <path d="M0 84L27 90 55 85 77 95 88 94 118 111 155 105 180 100 202 86 220 90V180H0Z" fill={ink} opacity=".74" />
      <path d="M0 111Q135 105 220 110V180H0Z" fill={'url(#' + id + 'wave)'} />
      {points.slice(0,20).map(i => <path key={i} d={'M' + (x - 18 + (i * 13) % 17) + ' ' + (110 + i * 2.8) + 'h' + (25 - i % 4 * 5)}
        stroke={sun} strokeWidth=".9" opacity={1 - i / 20} />)}
      <path fill={ink} d="M0 90L32 98 57 110 95 118 100 121 66 123 99 130 136 135 79 152 0 158ZM220 103L188 112 180 117 205 120 193 130 140 153 119 180H220Z" />
    </>}
    {motif === 1 && <g transform={'translate(' + x + ' 82) rotate(-31)'}>
      {points.slice(0,13).map(i => <ellipse key={i} rx={83 + i * 3} ry={15 + i * 2} stroke={sun} fill="none"
        strokeWidth={i % 3 ? '.38' : '1.2'} opacity=".64" />)}
      <circle r="48" fill={'url(#' + id + 'orb)'} />
      <path d="M-99 0A99 26 0 0 0 99 0" stroke={light} strokeWidth="9" opacity=".7" fill="none" />
      <path d="M-108 0A108 28 0 0 0 108 0" stroke={sun} strokeWidth="2" fill="none" />
      <circle r="5" cx="-36" cy="-57" fill={sun} />
    </g>}
    {motif === 2 && <g transform={'translate(' + x + ' 88) rotate(-24)'}>
      <circle r="58" fill={ink} />
      {points.map(i => <circle key={i} r={20 + i} stroke={i % 6 ? mid : light} opacity={i % 6 ? '.6' : '.9'} strokeWidth=".55" fill="none" />)}
      <circle r="19" fill={sun} /><circle r="4" fill={ink} />
      {points.slice(0,10).map(i => <path key={i} fill={i === 3 ? sun : light}
        d={'M-241 ' + (i * 4 - 25) + 'H-71L-54 ' + (i * 2 - 11) + 'L-75 ' + (i * 4 - 23) + 'H-241Z'} />)}
      <path d="M0 -20L-12 -57H12ZM0 20L-12 57H12Z" fill={sun} opacity=".24" />
    </g>}
    {motif === 3 && <g transform="rotate(23 110 90)">
      {points.slice(0,24).map(i => <rect key={i} x={-36 + i * 9} y={-52 + i * 5} width="85" height="240" rx="39"
        fill={'url(#' + id + 'wave)'} stroke={sun} strokeWidth=".6" />)}
    </g>}
    {motif === 4 && <>
      <circle cx={x} cy="75" r="52" fill={sun} />
      {points.slice(0,20).map(i => <path key={i} transform={'translate(0 ' + i * 7 + ')'}
        d={'M-15 75C45 ' + (4 + i * 5) + ' 136 ' + (177 - i * 7) + ' 235 32V200H0Z'}
        fill={'url(#' + id + 'wave)'} stroke={sun} strokeWidth=".62" />)}
    </>}
  </svg>
})
