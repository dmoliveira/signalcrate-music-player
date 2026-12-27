import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowDown, ArrowUp, Ellipsis, FolderOpen, FolderTree, HardDrive, Heart, ListMusic, ListPlus, Music,
  Plus, Search, SkipForward, Trash2, X
} from 'lucide-react'
import { formatTime, moveTrack, trackFolder, type Profile, type Track } from './model'
import { enqueue, toggleFavorite, updateList } from './queue'
import type { UpdateProfile } from './playback'

type View = 'playlist' | 'queue' | 'favorites'

export function Playlist({ profile: p, update, index, available, playing, play, open, aboutTrack, subfolders, busy, connect }: {
  profile: Profile; update: UpdateProfile; index: Map<string, Track>; available: Set<string>
  playing: boolean; play: (id: string, list: string, folder?: string) => void
  open: (target: 'playlist' | 'sources' | 'files' | 'rename') => void
  aboutTrack: (track: Track, add?: boolean) => void; subfolders: React.ReactNode; busy: boolean
  connect?: () => void
}) {
  const [view, setView] = useState<View>('playlist')
  const [search, setSearch] = useState('')
  const [selectedFolder, setSelectedFolder] = useState(p.playingList === p.list ? p.playingFolder || '' : '')
  const [actionId, setActionId] = useState<string>()
  const list = p.lists.find(item => item.id === p.list)!
  const favorites = useMemo(() => new Set(p.favorites), [p.favorites])
  const priority = useMemo(() => new Set(p.requests), [p.requests])
  const queued = p.requests.length + p.remaining.length
  const folders = useMemo(() => {
    const counts = new Map<string, number>()
    for (const id of list.tracks) {
      const track = index.get(id)
      if (!track?.folder) continue
      const path = trackFolder(track)
      counts.set(path, (counts.get(path) || 0) + 1)
    }
    return [...counts].sort(([a], [b]) => a.localeCompare(b))
  }, [index, list.tracks])
  const folder = view === 'playlist' && folders.some(([path]) => path === selectedFolder) ? selectedFolder : ''
  const entries = useMemo(() => {
    const ids = view === 'queue' ? [...p.requests, ...p.remaining] : view === 'favorites' ? p.favorites : list.tracks
    const term = search.trim().toLocaleLowerCase()
    return ids.flatMap((id, i) => {
      const item = index.get(id)
      if (!item || (folder && trackFolder(item) !== folder)) return []
      if (term && ![item.title, item.artist, item.album, item.path].some(value => value?.toLocaleLowerCase().includes(term))) return []
      return [{ item, ordinal: i }]
    })
  }, [index, list.tracks, view, search, folder, p.favorites, p.requests, p.remaining])
  const actions = actionId ? index.get(actionId) : undefined
  const ref = useRef<HTMLOListElement>(null)
  const drag = useRef(-1)
  const [window, setWindow] = useState({ top: 0, height: 410, row: 54 })
  const first = Math.max(0, Math.min(entries.length - 1, Math.floor(window.top / window.row) - 6))
  const last = Math.ceil((window.top + window.height) / window.row) + 6
  const activeIndex = useMemo(() => entries.findIndex(({ item }) => item.id === p.current), [entries, p.current])
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const refresh = () => setWindow({
      top: element.scrollTop, height: element.clientHeight,
      row: parseFloat(getComputedStyle(element).getPropertyValue('--row-height')) || 54
    })
    const observer = new ResizeObserver(refresh)
    observer.observe(element)
    refresh()
    return () => observer.disconnect()
  }, [entries.length > 0])
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || activeIndex < 0) return
    const top = activeIndex * window.row
    if (top < element.scrollTop || top + window.row > element.scrollTop + element.clientHeight) {
      element.scrollTop = Math.max(0, top - window.row)
      setWindow(prev => ({ ...prev, top: element.scrollTop }))
    }
  }, [p.current, view, window.row, p.list])
  function resetScroll() {
    setActionId(undefined)
    if (ref.current) ref.current.scrollTop = 0
    setWindow(prev => ({ ...prev, top: 0 }))
  }
  function switchView(value: View) {
    setView(value)
    setSearch('')
    resetScroll()
  }
  function move(from: number, to: number) {
    update(prev => updateList(prev, moveTrack(list.tracks, from, to)))
  }
  function remove(id: string) {
    if (view === 'playlist') update(prev => updateList(prev, list.tracks.filter(key => key !== id)))
    if (view === 'queue') update({ requests: p.requests.filter(key => key !== id), remaining: p.remaining.filter(key => key !== id) })
    if (view === 'favorites') update(prev => toggleFavorite(prev, id))
    setActionId(undefined)
  }
  function keys(event: KeyboardEvent<HTMLButtonElement>, row: number) {
    const element = ref.current
    if (!element || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 : row + (event.key === 'ArrowDown' ? 1 : -1)
    if (next < 0 || next >= entries.length) return
    if (event.altKey && view === 'playlist' && !search && !folder) move(row, next)
    const top = next * window.row
    if (top < element.scrollTop) element.scrollTop = top
    if (top + window.row > element.scrollTop + element.clientHeight) element.scrollTop = top + window.row - element.clientHeight
    setWindow(prev => ({ ...prev, top: element.scrollTop }))
    requestAnimationFrame(() => element.querySelector<HTMLButtonElement>('[data-row="' + next + '"]')?.focus())
  }
  function action(title: string, icon: React.ReactNode, onClick: () => void, disabled = false) {
    return <button disabled={disabled} onClick={() => { onClick(); setActionId(undefined) }}>{icon}{title}</button>
  }
  return <section className="panel playlist" aria-label="Playlist">
    <div className="panel-title list-head">
      <ListMusic size={19} />
      <select aria-label="Choose playlist" className="listname" value={p.list} onChange={event => {
        update({ list: event.target.value })
        setSelectedFolder('')
        switchView('playlist')
      }}>
        {p.lists.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <button aria-label="Rename playlist" title="Rename playlist" onClick={() => open('rename')}>
        <Ellipsis />
      </button>
      <button aria-label="New playlist" title="New playlist" onClick={() => { switchView('playlist'); open('playlist') }}><Plus /></button>
      <button aria-label="Sources" title="Add a folder or manage sources" onClick={() => open('sources')}><FolderOpen /></button>
      <button className="accent" onClick={() => { switchView('playlist'); open('files') }}><Plus />Add files</button>
    </div>
    <div className="tabs" role="group" aria-label="Library view">
      <button aria-pressed={view === 'playlist'} onClick={() => switchView('playlist')}>Playlist <span>{list.tracks.length}</span></button>
      <button aria-pressed={view === 'queue'} onClick={() => switchView('queue')}>Up next <span>{queued}</span></button>
      <button aria-pressed={view === 'favorites'} onClick={() => switchView('favorites')}>Favorites <span>{favorites.size}</span></button>
    </div>
    {(entries.length > 0 || search || folder) && <div className="search">
      <Search size={17} />
      <input placeholder="Find a track" aria-label="Find a track" value={search} onChange={event => {
        setSearch(event.target.value)
        resetScroll()
      }} />
      {search && <button aria-label="Clear search" onClick={() => setSearch('')}><X /></button>}
      {view === 'playlist' && folders.length > 1 && <div className={'folder-filter' + (folder ? ' filtered' : '')}>
        <FolderTree aria-hidden="true" size={16} />
        <select aria-label="Filter by folder" title={folder || 'All folders'} value={folder} onChange={event => {
          setSelectedFolder(event.target.value)
          resetScroll()
        }}>
          <option value="">All folders</option>
          {folders.map(([path, count]) => <option key={path} value={path}>{path} ({count})</option>)}
        </select>
      </div>}
      {view === 'queue' && !search && <button onClick={() => update({ remaining: [], requests: [] })}>Clear queue</button>}
    </div>}
    {!entries.length && <div className="empty">
      {search ? <><Search size={26} /><strong>No matching tracks</strong>
        <button className="outline" onClick={() => setSearch('')}>Clear search</button></> :
        view === 'queue' ? <><ListPlus size={26} /><strong>Nothing up next</strong>
          <span>Use the track menu to play a song next or add it to the end.</span></> :
        view === 'favorites' ? <><Heart size={26} /><strong>No favorites yet</strong>
          <span>Click the heart beside a track to save it here.</span></> :
        <><Music size={26} /><strong>{connect ? 'Play from your mounted folder' : 'Drop a folder or audio files here'}</strong>
          <span>{connect ? 'Use the folder selected in the Mac launcher.' : 'Drag a mounted network folder from Finder or File Explorer.'}</span>
          <div className="folder-actions">
            <button className={connect ? 'accent' : 'outline'} disabled={busy} onClick={() => connect ? connect() : open('sources')}>
              <FolderOpen />{connect ? 'Connect mounted folder' : 'Add folder'}
            </button>
            {subfolders}
          </div></>}
    </div>}
    {entries.length > 0 && <ol ref={ref} aria-label="Tracks" onScroll={event => {
      const top = event.currentTarget.scrollTop
      setWindow(prev => ({ ...prev, top }))
      setActionId(undefined)
    }}>
      <li aria-hidden="true" className="spacer" style={{ height: first * window.row }} />
      {entries.slice(first, last).map(({ item, ordinal }, i) => {
        const row = first + i
        const active = item.id === p.current
        const favorite = favorites.has(item.id)
        return <li key={item.id} aria-setsize={entries.length} aria-posinset={row + 1}
          className={active ? 'active' : ''} draggable={view === 'playlist' && !search && !folder}
          onDragStart={event => { drag.current = ordinal; event.dataTransfer.setData('text/plain', item.title) }}
          onDragEnd={() => { drag.current = -1 }}
          onDrop={event => {
            if (event.dataTransfer.files.length || search || folder || drag.current < 0) return
            move(drag.current, ordinal)
          }}>
          <button className="row" title={item.path} data-row={row} aria-current={active ? 'true' : undefined}
            onKeyDown={event => keys(event, row)}
            onClick={() => play(item.id, view === 'playlist' ? p.list : view, folder || undefined)}>
            <span className="index">{active && playing ? <span className="playing-bars" aria-label="Playing">
              <i /><i /><i /><i />
            </span> : String(ordinal + 1).padStart(2, '0')}</span>
            <span className="row-label"><strong>{item.title}</strong>
              <small>{item.artist || item.path.split('/').slice(1, -1).join(' / ')}</small>
            </span>
            <span className={'row-source' + (available.has(item.id) ? '' : ' offline')}>
              {available.has(item.id) ? item.source : 'Reconnect'}
            </span>
            <time>{formatTime(item.duration)}</time>
          </button>
          <button className="heart" aria-label={'Favorite ' + item.title} aria-pressed={favorite}
            title={favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={() => update(prev => toggleFavorite(prev, item.id))}>
            <Heart fill={favorite ? 'currentColor' : 'none'} />
          </button>
          <button className="track-menu" aria-label={'Actions for ' + item.title} aria-expanded={actionId === item.id}
            title="Track actions" onClick={event => {
              setActionId(actionId === item.id ? undefined : item.id)
              if (event.detail === 0) requestAnimationFrame(() => {
                ref.current?.parentElement?.querySelector<HTMLButtonElement>('.track-actions > button')?.focus()
              })
            }}><Ellipsis /></button>
        </li>
      })}
      <li aria-hidden="true" className="spacer" style={{ height: Math.max(0, entries.length - last) * window.row }} />
    </ol>}
    {actions && <div className="track-actions" role="group" aria-label="Track actions" onKeyDown={event => {
      if (event.key === 'Escape') {
        setActionId(undefined)
        ref.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus()
      }
    }}>
      <div><strong>{actions.title}</strong><button aria-label="Close track actions" onClick={() => setActionId(undefined)}><X /></button></div>
      {view !== 'queue' && action(priority.has(actions.id) ? 'Move to front' : 'Play next', <SkipForward />, () => update(prev => enqueue(prev, actions.id, true)))}
      {view !== 'queue' && action('Add to end of queue', <ListPlus />, () => update(prev => enqueue(prev, actions.id, false)))}
      {action('Add to playlist', <ListPlus />, () => aboutTrack(actions, true))}
      {action('Track details', <HardDrive />, () => aboutTrack(actions))}
      {view === 'playlist' && !folder && !search && <>
        {action('Move up', <ArrowUp />, () => move(list.tracks.indexOf(actions.id), list.tracks.indexOf(actions.id) - 1), list.tracks[0] === actions.id)}
        {action('Move down', <ArrowDown />, () => move(list.tracks.indexOf(actions.id), list.tracks.indexOf(actions.id) + 1), list.tracks.at(-1) === actions.id)}
      </>}
      {action(view === 'queue' ? 'Remove from queue' : view === 'favorites' ? 'Remove from favorites' : 'Remove from playlist', <Trash2 />, () => remove(actions.id))}
    </div>}
  </section>
}
