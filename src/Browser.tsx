import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, ChevronLeft, ChevronRight, Folder, Heart, History, ListMusic, ListPlus, Play,
  RefreshCw, Search, SkipForward, Sparkles, X
} from 'lucide-react'
import { filterByName, foldersFor, pickTracks, playlistsFor, recentIds, type Collection } from './browse'
import { formatTime, type Profile, type Track } from './model'
import { Sleeve } from './Sleeve'

const icons = { favorites: Heart, recent: History, fresh: Sparkles, folder: Folder, playlist: ListMusic }
const countTracks = (count: number) => count.toLocaleString() + (count === 1 ? ' track' : ' tracks')

type Actions = {
  available: Set<string>
  play: (ids: string[], title: string, id: string) => void
  queue: (ids: string[]) => void
  save: (ids: string[]) => void
  reconnect: () => void
}
type Props = Actions & { profile: Profile; index: Map<string, Track> }

function SearchBox({ label, value, change, enter }: {
  label: string; value: string; change: (term: string) => void; enter?: () => void
}) {
  return <div className="collection-search">
    <Search />
    <input type="text" aria-label={label} placeholder={label === 'Find in collection' ? 'Find a track' : label} value={value} maxLength={128}
      onChange={e => change(e.target.value)} onKeyDown={e => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') {
          // Opening a collection moves focus to Back before the native key action.
          e.preventDefault()
          enter?.()
        }
        if (e.key === 'Escape' && value) { e.preventDefault(); change('') }
      }} />
    {value && <button aria-label="Clear filter" onClick={() => change('')}><X /></button>}
  </div>
}

function Pages({ page, change, count }: { page: number; change: (n: number) => void; count: number }) {
  if (count < 2) return null
  return <div className="collection-pages">
    <button aria-label="Previous page" disabled={!page} onClick={() => change(page - 1)}><ChevronLeft /></button>
    <span role="status">{page + 1} / {count}</span>
    <button aria-label="Next page" disabled={page + 1 >= count} onClick={() => change(page + 1)}><ChevronRight /></button>
  </div>
}

function Tile({ item, open }: { item: Collection; open: () => void }) {
  const Icon = icons[item.kind]
  const path = item.path.slice(0, Math.max(0, item.path.lastIndexOf('/')))
  const featured = item.kind !== 'folder' && item.kind !== 'playlist'
  const hint = item.kind === 'favorites' ? 'Tap a heart to save' : item.kind === 'recent' ? 'Play a track to begin' : 'No new picks'
  return <button className={featured ? 'mix-card' : 'album-card'} onClick={open} disabled={!item.ids.length}
    data-tip={item.path || item.title} aria-label={item.path || item.title}>
    <span className="record-case">
      {!featured && <i className="record-edge" />}
      <span className="illustration"><Sleeve name={item.key} kind={item.kind} /></span>
    </span>
    <span className="collection-label">
      <strong>{item.title}</strong>
      <small>{!featured && <Icon />}{path && <span>{path} · </span>}{item.ids.length ? countTracks(item.ids.length) : hint}</small>
    </span>
    {featured && <Icon className="mix-icon" />}
  </button>
}

const pageSize = 40
function CollectionView({ item, back, refresh, profile, index, available, play, queue, save, reconnect }: Props & {
  item: Collection; back: () => void; refresh: () => void
}) {
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => filterByName(item.ids.flatMap(id => index.get(id) || []), filter), [item.ids, filter, index])
  const ids = useMemo(() => rows.map(track => track.id), [rows])
  const online = useMemo(() => ids.filter(id => available.has(id)), [ids, available])
  const next = useMemo(() => online.filter(id => id !== profile.current), [online, profile.current])
  const pages = Math.ceil(ids.length / pageSize)
  const current = Math.min(page, Math.max(0, pages - 1))
  const start = current * pageSize
  function change(n: number) {
    setPage(n)
    if (scroller.current) scroller.current.scrollTop = 0
  }
  const label = filter.trim() ? item.title + ' · ' + filter.trim() : item.title
  const begin = (id = online[0]) => { if (id) play(online, label, id) }
  return <div className="collection-view">
    <div className="collection-nav">
      <button autoFocus onClick={back}><ArrowLeft />Browse</button>
      <SearchBox label="Find in collection" value={filter} change={term => { setFilter(term); change(0) }} enter={() => begin()} />
    </div>
    <div className="collection-detail">
      <span className="illustration"><Sleeve kind={item.kind} name={item.key} /></span>
      <div>
        <strong data-tip={item.path || item.title}>{item.title}</strong>
        <small>{countTracks(rows.length)}{item.kind === 'fresh' && ' outside your recent history'}</small>
        {online.length < ids.length && <button onClick={reconnect} className="reconnect-link">Reconnect {ids.length - online.length} offline</button>}
        <div className="collection-actions">
          <button className="accent" disabled={!online.length} onClick={() => begin()}><Play fill="currentColor" />Play</button>
          <button className="outline" disabled={!next.length} onClick={() => queue(next)}><SkipForward />Play next</button>
          <button className="outline" disabled={!ids.length} onClick={() => save(ids)}><ListPlus />Save</button>
          {item.kind === 'fresh' && <button data-tip="New picks" aria-label="New picks"
            onClick={() => { refresh(); setFilter(''); change(0) }}><RefreshCw /></button>}
        </div>
      </div>
    </div>
    <div className="collection-rows" ref={scroller}>
      {rows.slice(start, start + pageSize).map((track, i) =>
        <button key={track.id} className="collection-row" aria-current={profile.current === track.id}
          onClick={() => available.has(track.id) ? begin(track.id) : reconnect()} data-tip={track.path}>
          <span>{String(start + i + 1).padStart(2, '0')}</span>
          <span><strong>{track.title}</strong><small>{track.artist || trackFolderLabel(track)}</small></span>
          {available.has(track.id) ? <time>{formatTime(track.duration)}</time> : <small>Reconnect</small>}
        </button>)}
      {!rows.length && <p role="status">No tracks match this filter.</p>}
    </div>
    <Pages page={current} change={change} count={pages} />
  </div>
}

function trackFolderLabel(track: Track) {
  return track.path.split('/').at(-2) || track.source
}

const perPage = 8
export function BrowseMusic(props: Props) {
  const { profile: p, available } = props
  const [tab, setTab] = useState<'All' | 'Folders' | 'Playlists'>('All')
  const [filter, setFilter] = useState('')
  const [opened, open] = useState<Collection>()
  const [page, setPage] = useState(0)
  const [refreshed, setRefreshed] = useState<string[]>()
  const scroller = useRef<HTMLDivElement>(null)
  const lastButton = useRef<HTMLElement | null>(null)
  const recent = useMemo(() => recentIds(p.current, p.history), [p.current, p.history])
  const picks = useMemo(() => refreshed?.filter(id => available.has(id) && !recent.includes(id)) ??
    pickTracks(available, recent), [available, recent, refreshed])
  const folders = useMemo(() => foldersFor(p.tracks), [p.tracks])
  const lists = useMemo(() => playlistsFor(p.lists), [p.lists])
  const items = useMemo(() => filterByName(tab === 'Playlists' ? lists : tab === 'Folders' ? folders : [...folders, ...lists], filter),
    [folders, lists, tab, filter])
  const mixes: Collection[] = [
    { key: 'fresh', kind: 'fresh', title: 'Fresh picks', path: '', ids: picks },
    { key: 'recent', kind: 'recent', title: 'Recent tracks', path: '', ids: recent },
    { key: 'favorites', kind: 'favorites', title: 'Favorites', path: '', ids: p.favorites }
  ]
  const pages = Math.ceil(items.length / perPage)
  const current = Math.min(page, Math.max(0, pages - 1))
  function change(n: number) {
    setPage(n)
    if (scroller.current) scroller.current.scrollTop = 0
  }
  function select(item: Collection) {
    lastButton.current = document.activeElement as HTMLElement
    open(item)
  }
  useEffect(() => {
    if (!opened) lastButton.current?.focus({ preventScroll: true })
  }, [opened])
  return <div className="music-browser">
    <div className="collection-view" hidden={!!opened}>
      <div className="collection-nav">
        <div className="collection-tabs" role="group" aria-label="Browse by">
          {(['All', 'Folders', 'Playlists'] as const).map(name =>
            <button key={name} aria-pressed={name === tab} onClick={() => { setTab(name); change(0) }}>{name}</button>)}
        </div>
        <SearchBox label="Find a folder or playlist" value={filter}
          change={term => { setFilter(term); change(0) }} enter={() => { if (items.length) select(items[0]) }} />
      </div>
      <div className="collection-grid" ref={scroller}>
        {tab === 'All' && !filter.trim() && !current && <div className="featured-mixes">
          {mixes.map(item => <Tile key={item.key} item={item} open={() => select(item)} />)}
        </div>}
        <div className="collection-heading">
          <h3>{filter.trim() ? 'Results' : tab === 'All' ? 'Your collection' : tab}</h3>
          <span>{filter.trim() || tab !== 'All' ? items.length : countTracks(p.tracks.length)}</span>
        </div>
        <div className="album-grid">
          {items.slice(current * perPage, (current + 1) * perPage).map(item =>
            <Tile key={item.key} item={item} open={() => select(item)} />)}
        </div>
        {!items.length && <p role="status">{filter.trim() ? 'No matches. Try another name.' : 'No music here yet.'}</p>}
      </div>
      <Pages page={current} change={change} count={pages} />
    </div>
    {opened && <CollectionView {...props} item={opened} back={() => open(undefined)} refresh={() => {
      const ids = pickTracks(available, recent)
      open({ ...opened, ids })
      setRefreshed(ids)
    }} />}
  </div>
}
