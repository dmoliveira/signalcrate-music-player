import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export type Option = { value: string; label: string; detail?: string }
export const options = (values: readonly string[]) => values.map(value => ({ value, label: value }))

// Anchor menus outside scrolling panels but inside the active modal's focus boundary.
export function Picker({ label, value, items, change, className = '', placeholder }: {
  label: string; value: string; items: Option[]; change: (value: string) => void
  className?: string; placeholder?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const selected = items.findIndex(item => item.value === value)
  const [highlight, setHighlight] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const type = useRef({ term: '', last: 0 })

  useLayoutEffect(() => {
    const input = trigger.current
    const popup = box.current
    if (!open || !input || !popup) return
    function place() {
      if (!input || !popup) return
      const bounds = input.getBoundingClientRect()
      const width = Math.min(innerWidth - 20, Math.max(bounds.width, className === 'folders' ? 340 : className === 'tone' ? 314 : 204))
      const below = innerHeight - bounds.bottom - 12
      const above = bounds.top - 12
      const up = below < 205 && above > below
      Object.assign(popup.style, {
        width: width + 'px', maxHeight: Math.min(300, Math.max(60, up ? above : below)) + 'px',
        left: Math.max(10, Math.min(bounds.left, innerWidth - width - 10)) + 'px',
        top: up ? 'auto' : bounds.bottom + 5 + 'px',
        bottom: up ? innerHeight - bounds.top + 5 + 'px' : 'auto'
      })
    }
    function outside(event: Event) {
      if (!popup?.contains(event.target as Node) && !input?.contains(event.target as Node)) setOpen(false)
    }
    place()
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, className])
  useLayoutEffect(() => {
    if (open) box.current?.children[highlight]?.scrollIntoView({ block: 'nearest' })
  }, [open, highlight])
  function choose(index: number) {
    if (items[index]) change(items[index].value)
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  function keys(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key
    if (key === 'Tab') { setOpen(false); return }
    if (key === 'Escape' && open) setOpen(false)
    else if (key === 'ArrowDown' || key === 'ArrowUp') {
      setHighlight(open ? (highlight + (key === 'ArrowDown' ? 1 : -1) + items.length) % items.length : Math.max(0, selected))
      setOpen(true)
    } else if (open && (key === 'Enter' || key === ' ')) choose(highlight)
    else if (open && (key === 'Home' || key === 'End')) setHighlight(key === 'Home' ? 0 : items.length - 1)
    else if (key.length === 1 && key !== ' ') {
      const now = Date.now()
      const term = (now - type.current.last < 600 ? type.current.term : '') + key.toLowerCase()
      type.current = { term, last: now }
      const match = items.findIndex(item => item.label.toLowerCase().startsWith(term))
      if (match >= 0) { setHighlight(match); setOpen(true) }
    } else return
    event.stopPropagation()
    event.preventDefault()
  }
  const host = trigger.current?.closest('dialog, main')
  return <>
    <button type="button" className={'picker ' + className} ref={trigger}
      role="combobox" aria-expanded={open} aria-controls={open ? id : undefined}
      aria-activedescendant={open ? id + '-' + highlight : undefined}
      aria-label={label} data-tip={label} onKeyDown={keys} onClick={event => {
        // WebKit does not automatically transfer focus on a pointer click.
        event.currentTarget.focus({ preventScroll: true })
        setHighlight(Math.max(0, selected))
        setOpen(!open)
      }}>
      <span>{items[selected]?.label ?? placeholder}</span><ChevronDown />
    </button>
    {open && host && createPortal(<div className="pick-menu" data-kind={className} role="listbox" id={id} ref={box} aria-label={label}>
      {items.map(({ value: key, label: name, detail }, i) => <div role="option" aria-selected={i === selected}
        className={i === highlight ? 'pointed' : ''} key={key} id={id + '-' + i}
        onPointerDown={e => e.preventDefault()} onClick={() => choose(i)}>
        <span>{name}</span>{detail && <small>{detail}</small>}{i === selected && <Check />}
      </div>)}
    </div>, host)}
  </>
}

export function Hints({ doc = document }: { doc?: Document }) {
  const [tip, show] = useState<HTMLElement>()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const browser = doc.defaultView ?? window
    let timer = 0
    function hide() {
      browser.clearTimeout(timer)
      show(undefined)
    }
    function enter(e: PointerEvent) {
      hide()
      if (e.pointerType !== 'mouse') return
      const el = (e.target as Element).closest<HTMLElement>('[data-tip]')
      if (el) timer = browser.setTimeout(() => {
        if (el.isConnected && el.matches(':hover') && !el.matches('[aria-expanded=true]')) show(el)
      }, 490)
    }
    doc.addEventListener('pointerover', enter)
    doc.addEventListener('pointerout', hide)
    doc.addEventListener('pointerdown', hide)
    doc.addEventListener('scroll', hide, true)
    doc.addEventListener('keydown', hide)
    return () => {
      browser.clearTimeout(timer)
      doc.removeEventListener('pointerover', enter)
      doc.removeEventListener('pointerout', hide)
      doc.removeEventListener('pointerdown', hide)
      doc.removeEventListener('scroll', hide, true)
      doc.removeEventListener('keydown', hide)
    }
  }, [doc])
  useLayoutEffect(() => {
    if (!ref.current || !tip) return
    const el = ref.current
    const r = tip.getBoundingClientRect()
    const win = doc.defaultView
    if (!win) return
    el.style.top = (r.bottom + el.offsetHeight + 10 < win.innerHeight ? r.bottom + 6 : Math.max(5, r.top - el.offsetHeight - 6)) + 'px'
    el.style.left = Math.max(6, Math.min(win.innerWidth - el.offsetWidth - 6, r.left + (r.width - el.offsetWidth) / 2)) + 'px'
  }, [tip, doc])
  const host = tip?.closest('dialog, main')
  return host ? createPortal(<div ref={ref} className="tip" role="tooltip">{tip?.dataset.tip}</div>, host) : null
}
