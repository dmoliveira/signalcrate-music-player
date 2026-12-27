import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, Search, SkipForward, X } from 'lucide-react'
import { jumpResults } from './jump'
import type { Profile, Track } from './model'
import { Jacket } from './Jacket'

export function Jump({ profile, index, available, choose, cover }: {
  profile: Profile; index: Map<string, Track>; available: Set<string>; cover?: string
  choose: (id: string, next: boolean) => void
}) {
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const { current, history, requests, remaining, favorites } = profile
  const results = useMemo(() => jumpResults(query, index, available, { current, history, requests, remaining, favorites }),
    [query, index, available, current, history, requests, remaining, favorites])
  const active = Math.min(cursor, Math.max(0, results.length - 1))
  const item = results[active]
  const connected = item && available.has(item.id)
  // One page stays small even for a one-letter search on a large NAS.
  const page = Math.floor(active / 10) * 10
  useLayoutEffect(() => {
    const el = document.getElementById(id + '-' + active)
    if (el) el.scrollIntoView({ block: 'nearest' })
  }, [active, id, query])
  function move(to: number) {
    input.current?.focus({ preventScroll: true })
    setCursor(Math.max(0, Math.min(to, results.length - 1)))
  }
  return <div className="jump">
    <div className="jump-search">
      <Search /><input ref={input} data-focus type="text" role="combobox" aria-label="Search all tracks" aria-expanded="true"
        autoComplete="off" spellCheck={false} aria-controls={id} aria-activedescendant={item ? id + '-' + active : undefined}
        placeholder="Title, artist, album or folder" value={query} maxLength={128}
        onChange={event => { setQuery(event.target.value); setCursor(0) }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') {
            if (item && (!event.shiftKey || (connected && item.id !== current))) choose(item.id, event.shiftKey)
          } else if (event.key === 'ArrowDown') move(active + 1)
          else if (event.key === 'ArrowUp') move(active - 1)
          else if (event.key === 'PageDown') move(active + 10)
          else if (event.key === 'PageUp') move(active - 10)
          else return
          event.preventDefault()
        }} />
      {query && <button aria-label="Clear jump search" onClick={() => { setQuery(''); move(0) }}><X /></button>}
    </div>
    <div className="jump-count">
      <span role="status">{query.trim() ? results.length.toLocaleString() + (results.length === 1 ? ' match' : ' matches') : 'Quick picks'}</span>
      {results.length > 10 && <><button onClick={() => move(page - 10)} disabled={!page}>Previous</button>
        <span>{page+1}–{Math.min(results.length, page+10)}</span>
        <button onClick={() => move(page + 10)} disabled={page + 10 >= results.length}>Next</button></>}
    </div>
    <div className="jump-list" role="listbox" aria-label="Matching tracks" id={id}>
      {results.slice(page, page + 10).map((entry, i) => {
        const row = page + i
        return <button key={entry.id} role="option" tabIndex={-1} id={id + '-' + row}
          aria-setsize={results.length} aria-posinset={row+1} aria-selected={row === active}
          onClick={e => choose(entry.id, e.shiftKey && available.has(entry.id))}>
          <Jacket path={profile.illustrated ? entry.path : undefined} cover={entry.id === current ? cover : undefined} />
          <span><strong>{entry.title}</strong>
            <small>{[entry.artist, entry.album].filter(Boolean).join(' · ') || entry.path.split('/').slice(0, -1).join(' / ') || entry.source}</small>
          </span>
          {!available.has(entry.id) ? <small>Reconnect</small> :
            entry.id === current ? <small>Current</small> : row === active && <CornerDownLeft />}
        </button>
      })}
    </div>
    {!results.length && <p>No matching tracks. Try fewer words or a folder name.</p>}
    <div className="jump-actions">
      <button className="outline" aria-label="Play highlighted track next" disabled={!connected || item.id === current}
        onClick={() => item && choose(item.id, true)}><SkipForward />Play next <kbd>⇧ ↵</kbd></button>
      <button className="accent" disabled={!item} onClick={() => item && choose(item.id, false)}>
        {item && !connected ? 'Reconnect' : 'Play now'} <kbd>↵</kbd>
      </button>
    </div>
  </div>
}
