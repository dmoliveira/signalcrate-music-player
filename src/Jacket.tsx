import { memo, useState } from 'react'
import { jacketSlot, spriteCenter } from './jackets'

export const Jacket = memo(function Jacket({ path, cover, className = '', slot }: {
  path?: string; cover?: string; className?: string; slot?: number
}) {
  const [broken, setBroken] = useState<string>()
  const cell = slot ?? (path ? jacketSlot(path) : undefined)
  const src = cover && broken !== cover ? cover : cell === undefined ? './cover.webp' : undefined
  const position = cell === undefined ? undefined : spriteCenter(cell % 4) + ' ' + spriteCenter(Math.floor(cell / 4))
  return <span className={'jacket ' + className} aria-hidden="true" data-cell={src ? undefined : cell}
    style={src ? undefined : { backgroundPosition: position }}>
    {src && <img alt="" draggable={false} src={src} onError={() => setBroken(src)} />}
  </span>
})

export function CoverFan() {
  return <span className="cover-fan" aria-hidden="true">
    <Jacket slot={3} /><Jacket slot={0} /><Jacket slot={5} />
  </span>
}
