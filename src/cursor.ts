import { useEffect, useMemo } from 'react'
import type { Skin } from './model'

const colors: Record<Skin, string> = {
  Cobalt: '#69d9ff', Dusk: '#ff9780', Mono: '#ffffff',
  Graphite: '#b2fb28', Silver: '#2477f6', Ultraviolet: '#ff68ed',
  Amber: '#ffb451', Lagoon: '#57e5d6', Arcade: '#7ff579'
}

// The native cursor owns the tip at (2, 2), even when the main thread is busy.
// Vector edges and the contrasting outline work on light and dark materials.
function pointer(color: string, active: boolean, still: boolean) {
  const shape = 'M2 2L4 21Q4.2 22 5 21L9.2 16.9L13.4 25.3Q13.8 26 14.5 25.7L17.6 24.1Q18.1 23.9 17.8 23.2L13.5 14.9L19.8 14.5Q20.9 14.4 20 13.5Z'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="29" viewBox="0 0 30 29">
    <defs><linearGradient id="a" x2=".65" y2="1">
      <stop stop-color="white"/><stop offset=".36" stop-color="${active ? color : '#f7fbff'}"/>
      <stop offset="1" stop-color="${color}"/>
    </linearGradient></defs>
    <path d="${shape}" transform="translate(0 1)" fill="#000" stroke="#000" stroke-width="2.6" stroke-linejoin="round" opacity=".23"/>
    <path d="${shape}" fill="url(#a)" stroke="#101421" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M3.7 5.1L5 17.4L6.6 15.6Z" fill="white" opacity=".75"/>
    ${still ? `<path d="M18 7v3m4-6v6m4-4v4" stroke="#101421" stroke-width="3.7" stroke-linecap="round"/>
    <path d="M18 7v3m4-6v6m4-4v4" stroke="${color}" stroke-width="2" stroke-linecap="round"/>` : ''}
  </svg>`
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") 2 2, ' + (active ? 'pointer' : 'auto')
}

// Only a small equalizer beside the native pointer moves. Decay is time-based
// so it feels the same at 60 and 120 Hz. No animation loop runs at rest.
function follow(win: Window) {
  const doc = win.document
  const meter = doc.createElement('div')
  meter.className = 'pointer-meter'
  meter.setAttribute('aria-hidden', 'true')
  const bars = [5, 8, 4].map(height => {
    const bar = doc.createElement('i')
    meter.append(bar)
    return { bar, height }
  })
  let x = 0, y = 0, last = 0, frame = 0
  let energy = 0, pulse = 0, offsetX = 0, offsetY = 0
  function hide() {
    if (frame) win.cancelAnimationFrame(frame)
    meter.remove()
    frame = energy = pulse = offsetX = offsetY = last = 0
  }
  function draw(now: number) {
    frame = 0
    if (!meter.isConnected || win.closed) return
    const dt = last ? Math.min(100, Math.max(0, now - last)) : 0
    last = now
    const settle = Math.exp(-dt / 42)
    offsetX *= settle
    offsetY *= settle
    energy *= Math.exp(-dt / 95)
    pulse *= Math.exp(-dt / 125)
    const moving = energy + pulse > .025
    meter.style.transform = 'translate3d(' + (x + 16 - (moving ? offsetX : 0)) + 'px,' +
      (y - (moving ? offsetY : 0)) + 'px,0)'
    bars.forEach(({ bar, height }, i) => {
      const wave = Math.sin(now * .016 + 2.25 * i)
      const rise = moving ? energy * (1.6 * wave + .6) + pulse * (3 - i * .5) : 0
      bar.style.transform = 'scaleY(' + ((height + rise) / 10).toFixed(3) + ')'
    })
    if (moving) frame = win.requestAnimationFrame(draw)
    else last = 0
  }
  function move(event: PointerEvent) {
    const target = event.target as Element | null
    const host = target?.closest?.('dialog[open], main')
    if (!host || !target || event.pointerType !== 'mouse' ||
        target.closest('input:not([type=checkbox]),textarea,[contenteditable=true],:disabled,.show-controls,li[draggable=true] .row')) {
      if (meter.parentNode) hide()
      return
    }
    if (meter.parentNode !== host) {
      hide()
      host.append(meter)
    } else {
      const dx = event.clientX - x, dy = event.clientY - y
      energy = Math.min(1, energy + Math.hypot(dx, dy) * .027)
      offsetX = Math.max(-1.75, Math.min(1.75, offsetX + dx * .12))
      offsetY = Math.max(-1.75, Math.min(1.75, offsetY + dy * .12))
    }
    if (event.type === 'pointerdown') pulse = 1
    x = event.clientX
    y = event.clientY
    if (!frame) frame = win.requestAnimationFrame(draw)
  }
  const controller = new AbortController()
  const options = { signal: controller.signal, passive: true, capture: true }
  doc.addEventListener('pointermove', move, options)
  doc.addEventListener('pointerover', move, options)
  doc.addEventListener('pointerdown', move, options)
  doc.documentElement.addEventListener('pointerleave', hide, { signal: controller.signal })
  doc.addEventListener('pointercancel', hide, options)
  doc.addEventListener('dragstart', hide, options)
  doc.addEventListener('keydown', hide, options)
  win.addEventListener('blur', hide, { signal: controller.signal })
  return () => { controller.abort(); hide() }
}

export function usePointer(skin: Skin, enabled: boolean, motion: boolean, win = window as Window) {
  useEffect(() => {
    if (enabled && motion && !win.closed && win.matchMedia('(pointer: fine)').matches) return follow(win)
  }, [enabled, motion, win])
  return useMemo((): Record<string, string> => {
    if (!enabled) return {}
    return {
      '--cursor': pointer(colors[skin], false, !motion),
      '--cursor-active': pointer(colors[skin], true, !motion)
    }
  }, [skin, enabled, motion])
}
