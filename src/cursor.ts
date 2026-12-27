import { useEffect, useState } from 'react'
import type { Skin } from './model'

const colors: Record<Skin, string> = {
  Graphite: '#b2fb28', Silver: '#2477f6', Ultraviolet: '#ff68ed',
  Amber: '#ffb451', Lagoon: '#57e5d6', Arcade: '#7ff579'
}

// Keep the hotspot at the tip. The extra bars sit behind the pointer, away from the target.
function pointer(color: string, active: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const ctx = canvas.getContext('2d')!
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2
  ctx.strokeStyle = '#07090d'
  ctx.fillStyle = active ? color : '#fff'
  ctx.beginPath()
  ctx.moveTo(2, 2)
  ctx.lineTo(3, 24)
  ctx.lineTo(9, 18)
  ctx.lineTo(14, 28)
  ctx.lineTo(18, 26)
  ctx.lineTo(13, 16)
  ctx.lineTo(22, 16)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = color
  const bars = [5, 10, 7]
  bars.forEach((height, i) => {
    const x = 20 + 4 * i
    ctx.strokeRect(x, 13 - height, 2, height)
    ctx.fillRect(x, 13 - height, 2, height)
  })
  return 'url(' + canvas.toDataURL() + ') 2 2'
}

export function usePointer(skin: Skin, enabled: boolean) {
  const [cursors, setCursors] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!enabled) {
      setCursors({})
      return
    }
    const color = colors[skin]
    setCursors({
      '--cursor': pointer(color, false) + ', auto',
      '--cursor-active': pointer(color, true) + ', pointer'
    })
  }, [skin, enabled])
  return cursors
}
