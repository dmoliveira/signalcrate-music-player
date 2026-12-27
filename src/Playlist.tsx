import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowDown, ArrowUp, Check, ListChecks, Ellipsis, FolderOpen, FolderTree, HardDrive, Heart, ListMusic, ListPlus, Music,
  Play, Plus, Search, SkipForward, Trash2, X
} from 'lucide-react'
import { formatTime, moveTrack, trackFolder, type Profile, type Track } from './model'
import { enqueue, selectTrack, toggleFavorite, updateList } from './queue'
import { watchSize } from './resize'
import { matchTracks } from './search'
import { Picker } from './Controls'
import type { UpdateProfile } from './playback'

type View = 'playlist' | 'queue' | 'favorites' | 'library'

export function Playlist({ profile: p, update, index, available, playing, play, open, aboutTrack, addTracks, subfolders, busy, connect }: {
  profile: Profile; update: UpdateProfile; index: Map<string, Track>; available: Set<string>
  playing: boolean; play: (id: string, list: string, folder?: string, matches?: string[]) => void
  open: (target: 'playlist' | 'sources' | 'files' | 'organize') => void
  addTracks: (ids: string[]) => void
  aboutTrack: (track: Track) => void; subfolders: React.ReactNode; busy: boolean
  connect?: () => void
}) {
  const [view, setView] = useState<View>('playlist')
  const [search, setSearch] = useState('')
  const [selectedFolder, setSelectedFolder] = useState(p.playingList === p.list ? p.playingFolder || '' : '')
  const [actionId, setActionId] = useState<string>()
  const [selection, select] = useState<Set<string>>()
  const [removing, removeSelected] = useState(false)
  const anchor = useRef<string | undefined>(undefined)
  const list = p.lists.find(item => item.id === p.list)!
  const favorites = useMemo(() => new Set(p.favorites), [p.favorites])
  const priority = useMemo(() => new Set(p.requests), [p.requests])
  const queued = p.requests.length + p.remaining.length
  const browse = view === 'playlist' || view === 'library'
  const library = useMemo(() => [...index.keys()], [index])
  const source = view === 'library' ? library : list.tracks
  const folders = useMemo(() => {
    const counts = new Map<string, number>()
    for (const id of source) {
      const track = index.get(id)
      if (!track?.folder) continue
      const path = trackFolder(track)
      counts.set(path, (counts.get(path) || 0) + 1)
    }
    return [...counts].sort(([a], [b]) => a.localeCompare(b))
  }, [index, source])
  const folder = browse && folders.some(([path]) => path === selectedFolder) ? selectedFolder : ''
  const entries = useMemo(() => {
    const ids = view === 'queue' ? [...p.requests, ...p.remaining] : view === 'favorites' ? p.favorites : source
    const match = search.trim() ? matchTracks(search.trim()) : undefined
    const result = ids.flatMap((id, i) => {
      const item = index.get(id)
      if (!item || (folder && trackFolder(item) !== folder)) return []
      const score = match ? match(item) : 0
      return Number.isFinite(score) ? [{ item, ordinal: i, score }] : []
    })
    return match ? result.sort((a, b) => a.score - b.score || a.ordinal - b.ordinal) : result
  }, [index, source, view, search, folder, p.favorites, p.requests, p.remaining])
  const resultIds = useMemo(() => search.trim() && view !== 'queue' ? entries.map(({ item }) => item.id) : undefined,
    [entries, view, search])
  function playRow(id: string) {
    play(id, view === 'playlist' ? p.list : view, folder || undefined, resultIds)
  }
  function queueNext(ids: string[]) {
    update(prev => enqueue(prev, ids, true))
    switchView('queue')
  }
  const allSelected = useMemo(() => !!selection && entries.length > 0 && entries.every(({ item }) =>
    selection.has(item.id)), [selection, entries])
  function toggleRow(row: number, range: boolean) {
    const id = entries[row].item.id
    const previous = entries.findIndex(({ item }) => item.id === anchor.current)
    const next = new Set(selection)
    if (range && previous >= 0) {
      for (let i = Math.min(previous, row); i <= Math.max(previous, row); i++) next.add(entries[i].item.id)
    } else if (next.has(id)) next.delete(id)
    else next.add(id)
    anchor.current = id
    removeSelected(false)
    select(next)
  }
  function finish() {
    select(undefined)
    anchor.current = undefined
    removeSelected(false)
  }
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
    refresh()
    return watchSize(element, refresh)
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
    finish()
    setView(value)
    setSearch('')
    resetScroll()
  }
  const previousList = useRef(p.list)
  useLayoutEffect(() => {
    if (previousList.current !== p.list) {
      previousList.current = p.list
      setSelectedFolder('')
      switchView('playlist')
    }
  }, [p.list])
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
    if (event.altKey && !selection && view === 'playlist' && !search && !folder) move(row, next)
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
      <Picker label="Choose playlist" className="listname" value={p.list} change={id => {
        update({ list: id })
        setSelectedFolder('')
        switchView('playlist')
      }} items={p.lists.map(item => ({ value: item.id, label: item.name, detail: String(item.tracks.length) }))} />
      <button aria-label="Organize playlist" data-tip="Organize playlist" onClick={() => open('organize')}>
        <Ellipsis />
      </button>
      <button aria-label="New playlist" data-tip="New playlist" onClick={() => { switchView('playlist'); open('playlist') }}><Plus /></button>
      <button aria-label="Sources" data-tip="Add a folder or manage sources" onClick={() => open('sources')}><FolderOpen /></button>
      <button className="accent" onClick={() => { switchView('playlist'); open('files') }}><Plus />Add files</button>
    </div>
    <div className="tabs" role="group" aria-label="Library view">
      <button aria-pressed={view === 'playlist'} onClick={() => switchView('playlist')}>Playlist <span>{list.tracks.length}</span></button>
      <button aria-pressed={view === 'queue'} onClick={() => switchView('queue')}>Up next <span>{queued}</span></button>
      <button aria-pressed={view === 'favorites'} onClick={() => switchView('favorites')}>Favorites <span>{favorites.size}</span></button>
      <button aria-pressed={view === 'library'} onClick={() => switchView('library')}>Library <span>{library.length}</span></button>
    </div>
    {(p.tracks.length > 0 || search || folder || selection) && <div className="search">
      <Search size={17} />
      <input placeholder="Find a track" aria-label="Find a track" maxLength={128} value={search} onKeyDown={event => {
        if (event.key === 'Escape') { setSearch(''); resetScroll() }
        if (event.key === 'Enter' && entries.length && !selection) {
          playRow(entries[0].item.id)
        }
      }} onChange={event => {
        setSearch(event.target.value)
        resetScroll()
      }} />
      {search && <>
        <small className="results" role="status">{entries.length}</small>
        <button aria-label="Clear search" onClick={() => { setSearch(''); resetScroll() }}><X /></button>
      </>}
      {browse && folders.length > 1 && <div className={'folder-filter' + (folder ? ' filtered' : '')}>
        <FolderTree aria-hidden="true" size={16} />
        <Picker label="Filter by folder" className="folders" value={folder} change={value => {
          setSelectedFolder(value)
          resetScroll()
        }} items={[{ value: '', label: 'All folders' }, ...folders.map(([path, count]) => ({
          value: path, label: path, detail: String(count)
        }))]} />
      </div>}
      <button aria-label="Select tracks" data-tip="Select tracks" disabled={!entries.length && !selection} aria-pressed={!!selection}
        onClick={() => { setActionId(undefined); if (selection) finish(); else select(new Set()) }}><ListChecks /></button>
      {view === 'queue' && !search && !selection && <button onClick={() => update({ remaining: [], requests: [] })}>Clear queue</button>}
    </div>}
    {!selection && !!resultIds?.length && <div className="bulk search-actions" role="group" aria-label="Search actions">
      <button className="accent" aria-label="Play search results" onClick={() => playRow(resultIds[0])}><Play fill="currentColor" />Play</button>
      <button aria-label="Queue search results next" onClick={() => queueNext(resultIds)}><SkipForward />Play next</button>
      <button aria-label="Save search results" onClick={() => addTracks(resultIds)}><ListPlus />Save</button>
    </div>}
    {!selection && !search && view === 'queue' && p.playingMatches && <div className="bulk" role="group" aria-label="Playback scope">
      {p.playingMix ? <span className="mix-title">Playing {p.playingMix}</span>
        : <span>Playing {p.playingMatches.length} search {p.playingMatches.length === 1 ? 'match' : 'matches'}</span>}
      <button className="outline" onClick={() => update(prev => {
        if (!prev.current) return prev
        const reset = selectTrack(prev, prev.current, prev.playingList || prev.list, prev.playingFolder)
        return { ...reset, position: prev.position }
      })}>{p.playingMix ? 'Exit mix' : 'Exit search mix'}</button>
    </div>}
    {selection && <div className="bulk" role="group" aria-label="Selected tracks">
      {removing ? <>
        <span>Remove {selection.size} from playlist?</span>
        <button className="outline" onClick={() => removeSelected(false)}>Cancel</button>
        <button className="accent" onClick={() => {
          update(prev => updateList(prev, list.tracks.filter(id => !selection.has(id))))
          finish()
        }}>Remove</button>
      </> : <>
        <button className="outline" disabled={!entries.length} onClick={() => {
          const next = new Set(selection)
          for (const { item } of entries) {
            if (allSelected) next.delete(item.id)
            else next.add(item.id)
          }
          select(next)
        }}>{allSelected ? 'Deselect' : 'Select all'}</button>
        <span aria-live="polite">{selection.size} selected</span>
        <button aria-label="Play selected next" data-tip="Play selected next" disabled={!selection.size}
          onClick={() => queueNext([...selection])}><SkipForward /></button>
        <button className="accent" aria-label="Add selected to playlist" disabled={!selection.size} onClick={() => {
          addTracks([...selection])
          finish()
        }}><ListPlus /> Add</button>
        {view === 'playlist' && <button aria-label="Remove selected" data-tip="Remove selected" disabled={!selection.size}
          onClick={() => removeSelected(true)}><Trash2 /></button>}
      </>}
      <button aria-label="Exit selection" onClick={finish}><X /></button>
    </div>}
    {!entries.length && <div className="empty">
      {search ? <><Search size={26} /><strong>No matching tracks</strong>
        <button className="outline" onClick={() => setSearch('')}>Clear search</button></> :
        view === 'playlist' && p.tracks.length ? <><ListMusic size={26} /><strong>This playlist is empty</strong>
          <span>Pick tracks from your library or drop new files here.</span>
          <button className="accent" onClick={() => { switchView('library'); select(new Set()) }}>Choose from library</button>
        </> : view === 'queue' ? <><ListPlus size={26} /><strong>Nothing up next</strong>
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
        const marked = selection?.has(item.id)
        return <li key={item.id} aria-setsize={entries.length} aria-posinset={row + 1}
          className={marked ? 'marked' : active ? 'active' : ''} draggable={!selection && view === 'playlist' && !search && !folder}
          onDragStart={event => { drag.current = ordinal; event.dataTransfer.setData('text/plain', item.title) }}
          onDragEnd={() => { drag.current = -1 }}
          onDrop={event => {
            if (event.dataTransfer.files.length || search || folder || drag.current < 0) return
            move(drag.current, ordinal)
          }}>
          <button className="row" data-tip={item.path} data-row={row} aria-current={active ? 'true' : undefined}
            onKeyDown={event => keys(event, row)}
            aria-pressed={selection ? marked : undefined}
            onClick={event => selection ? toggleRow(row, event.shiftKey) : playRow(item.id)}>
            <span className="index">{selection ? <i className="mark">{marked && <Check />}</i> : active && playing ? <span className="playing-bars" aria-label="Playing">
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
          {!selection && <><button className="heart" aria-label={'Favorite ' + item.title} aria-pressed={favorite}
            data-tip={favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={() => update(prev => toggleFavorite(prev, item.id))}>
            <Heart fill={favorite ? 'currentColor' : 'none'} />
          </button>
          <button className="track-menu" aria-label={'Actions for ' + item.title} aria-expanded={actionId === item.id}
            data-tip="Track actions" onClick={event => {
              setActionId(actionId === item.id ? undefined : item.id)
              if (event.detail === 0) requestAnimationFrame(() => {
                ref.current?.parentElement?.querySelector<HTMLButtonElement>('.track-actions > button')?.focus()
              })
            }}><Ellipsis /></button></>}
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
      {action(priority.has(actions.id) ? 'Move to front' : 'Play next', <SkipForward />, () => update(prev => enqueue(prev, actions.id, true)))}
      {view !== 'queue' && action('Add to end of queue', <ListPlus />, () => update(prev => enqueue(prev, actions.id, false)))}
      {action('Add to playlist', <ListPlus />, () => addTracks([actions.id]))}
      {action('Track details', <HardDrive />, () => aboutTrack(actions))}
      {view === 'playlist' && !folder && !search && <>
        {action('Move up', <ArrowUp />, () => move(list.tracks.indexOf(actions.id), list.tracks.indexOf(actions.id) - 1), list.tracks[0] === actions.id)}
        {action('Move down', <ArrowDown />, () => move(list.tracks.indexOf(actions.id), list.tracks.indexOf(actions.id) + 1), list.tracks.at(-1) === actions.id)}
      </>}
      {view !== 'library' && action(view === 'queue' ? 'Remove from queue' : view === 'favorites' ? 'Remove from favorites' : 'Remove from playlist', <Trash2 />, () => remove(actions.id))}
    </div>}
  </section>
}
