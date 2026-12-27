import { memo, useId, type PointerEvent } from 'react'

// Small, local specular highlights. No polling or animation loop when idle.
export function shine(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return
  const surface = (event.target as Element).closest<HTMLElement>('.controls button, .room-info, .panel')
  if (!surface) return
  const box = surface.getBoundingClientRect()
  surface.style.setProperty('--light-x', Math.round(event.clientX - box.left) + 'px')
  surface.style.setProperty('--light-y', Math.round(event.clientY - box.top) + 'px')
}

// The same curves pick up each skin's own spectrum. Unique IDs keep the
// full-window room, deck and detached window independent.
export const Backdrop = memo(function Backdrop() {
  const id = useId()
  const paint = (name: string) => 'url(#' + id + name + ')'
  return <svg className="glass-light" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id + 'silk'} x1="0%" y1="90%" x2="85%" y2="4%">
        <stop stopColor="var(--wave-a)" stopOpacity=".35" />
        <stop offset=".22" stopColor="var(--wave-b)" />
        <stop offset=".38" stopColor="var(--wave-a)" stopOpacity=".9" />
        <stop offset=".62" stopColor="var(--wave-c)" stopOpacity=".8" />
        <stop offset=".78" stopColor="var(--wave-b)" stopOpacity=".95" />
        <stop offset=".94" stopColor="var(--wave-a)" />
        <stop offset="1" stopColor="var(--wave-c)" stopOpacity=".48" />
      </linearGradient>
      <linearGradient id={id + 'edge'} x1="0%" y1="10%" x2="100%" y2="60%">
        <stop stopColor="var(--wave-a)" />
        <stop offset=".12" stopColor="white" />
        <stop offset=".28" stopColor="var(--wave-c)" />
        <stop offset=".56" stopColor="var(--wave-b)" stopOpacity=".26" />
        <stop offset=".79" stopColor="white" />
        <stop offset=".98" stopColor="var(--wave-c)" />
      </linearGradient>
      <radialGradient id={id + 'lens'} cx=".35" cy=".2" r=".84">
        <stop stopColor="var(--wave-b)" stopOpacity=".12" />
        <stop offset=".66" stopColor="var(--wave-c)" stopOpacity=".08" />
        <stop offset=".84" stopColor="var(--wave-a)" stopOpacity=".56" />
        <stop offset=".96" stopColor="white" stopOpacity=".48" />
        <stop offset="1" stopColor="var(--wave-b)" stopOpacity=".84" />
      </radialGradient>
    </defs>
    <path d="M-60 90 C470 10 270 955 1020 648 S1140 82 1740 106 V1010 H-60Z" fill={paint('silk')} opacity=".7" />
    <path d="M-20 940 C420 685 116 78 802 186 S1270 1180 1740 320 L1820 1210 H-80Z" fill={paint('lens')} stroke={paint('edge')} />
    <path d="M-120 468 C302 1228 448 324 975 240 S1450 730 1750 525 V886 C1110 490 630 1510 -120 806Z"
      fill={paint('silk')} stroke={paint('edge')} strokeWidth="2" />
    <path d="M-220 560 C184 1080 535 860 1000 457 S1560 59 1850 328 V1200 H-220Z" fill={paint('lens')} />
    {Array.from({ length: 14 }, (_, i) =>
      <path key={i} d={'M-120 ' + (468 + i * 20) + ' C302 ' + (1228 - i * 8) + ' 448 ' + (324 + i * 30) +
        ' 975 ' + (240 + i * 42) + ' S1450 ' + (730 + i * 7) + ' 1750 ' + (525 - i * 6)}
        fill="none" stroke={paint('edge')} opacity={.44 / (1 + i * .32)} strokeWidth={i % 5 ? 1 : 3} />)}
    <path d="M-140 1080 C596 1070 570 615 1035 710 S1430 984 1720 537 V1170 H-160Z"
      fill={paint('lens')} stroke={paint('edge')} strokeWidth="2" opacity=".72" />
  </svg>
})
