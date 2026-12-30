import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUp, Check, ChevronRight, Folder, FolderOpen, ListPlus, RefreshCw, Search, X } from 'lucide-react'
import { allTracks, catalog, fileType, nameTaken, trackContext, trackCount, uniqueName, type Filters } from './catalog'
import { connectLauncher, readMountedFolder } from './launcher'
import { type Profile, type Track } from './model'
import { Picker } from './Controls'
import { Jacket } from './Jacket'
import { LoadMeter } from './LoadMeter'
import { folderReading } from './loading'

export type Preview = Awaited<ReturnType<typeof readMountedFolder>> & { library: string }
type DrivePreview = import('./drive').DrivePreview

type BuildProps<T = Preview> = {
  profile: Profile
  back: () => void
  save: (ids: string[], name?: string, source?: T) => void
}

// The preview owns its request. Leaving it cannot attach a folder or change a playlist.
export function MountedPreview({ folder, ...props }: BuildProps & { folder: string }) {
  const [attempt, retry] = useState(0)
  const [progress, report] = useState(() => folderReading(folder))
  const [failed, fail] = useState(false)
  const [source, show] = useState<Preview>()
  const recursive = props.profile.includeSubfolders
  useEffect(() => {
    const request = new AbortController()
    const { signal } = request
    async function load() {
      const { library, folders, libraries } = await connectLauncher(signal, false)
      const url = libraries[folders.indexOf(folder)]
      if (!url) throw new Error('Missing folder')
      const result = await readMountedFolder(url, recursive, signal, !attempt, (count, tracks, total, path) => {
        if (!signal.aborted) report(folderReading(folder, count, tracks, total, path))
      })
      if (!signal.aborted) show({ ...result, library })
    }
    void load().catch(() => { if (!signal.aborted) fail(true) })
    return () => request.abort()
  }, [folder, recursive, attempt])
  function refresh() {
    show(undefined)
    fail(false)
    report(folderReading(folder))
    retry(value => value + 1)
  }
  if (source?.tracks.length) return <PlaylistBuilder {...props} source={source} refresh={refresh} />
  return <div className="folder-loader">
    <FolderOpen />
    <strong>{folder}</strong>
    {failed || source ? <p role="status">{failed ? 'Folder unavailable. Check the mounted share and retry.' :
      recursive ? 'No supported tracks found.' : 'No tracks at the top level. Go back and enable Include subfolders.'}</p>
      : <LoadMeter task={progress} />}
    <div>
      <button className="outline" onClick={props.back}>{failed || source ? 'Back' : 'Cancel scan'}</button>
      {(failed || source) && <button className="accent" onClick={refresh}><RefreshCw />Retry</button>}
    </div>
  </div>
}

const pageSize = 40
function PreviewTrack({ track, included }: { track: Track; included: boolean }) {
  return <div className="sample-track">
    <Jacket path={track.path} />
    <div><strong>{track.title}</strong><small>{trackContext(track)}</small></div>
    {included && <Check aria-label="Already in playlist" />}
    <small>{fileType(track)}</small>
  </div>
}

export function PlaylistBuilder<T extends Preview | DrivePreview>({ profile: p, source, save, back, refresh }: BuildProps<T> & {
  source?: T; refresh?: () => void
}) {
  const list = p.lists.find(item => item.id === p.list)!
  const existing = useMemo(() => new Set(list.tracks), [list.tracks])
  const root = source?.folder || ''
  const [filter, setFilter] = useState<Filters>({ ...allTracks, directory: root })
  const [limit, setLimit] = useState(pageSize)
  const [folders, setFolders] = useState(false)
  const [creating, create] = useState(!source)
  const [name, setName] = useState<string>()
  const scroller = useRef<HTMLDivElement>(null)
  const tracks = source?.tracks ?? p.tracks
  const { matches, formats, children, filenames, total } = useMemo(() => catalog(tracks, filter), [tracks, filter])
  const { directory, format, filename, query } = filter
  const label = directory.split('/').at(-1) || 'Library'
  const suggested = uniqueName(p.lists, [label, filename || format || query.trim()].filter(Boolean).join(' · '))
  const title = (name ?? suggested).trim()
  const duplicate = nameTaken(p.lists, title)
  const count = creating ? matches.length : matches.reduce((n, track) => n + Number(!existing.has(track.id)), 0)
  const skip = matches.length - count
  const disabled = !count || (creating && (!title || duplicate))
  function resetPage() {
    setLimit(pageSize)
    if (scroller.current) scroller.current.scrollTop = 0
  }
  function change(next: Partial<Filters>) {
    resetPage()
    setFolders(false)
    setFilter({ ...filter, ...next })
  }
  function enter(path: string) {
    change({ ...allTracks, directory: path })
  }
  const empty = !matches.length
  const submit = () => { if (!disabled) save(matches.map(track => track.id), creating ? title : undefined, source) }
  return <div className="playlist-builder">
    <div className="builder-path">
      <button aria-label="Back" onClick={back}><ArrowLeft /></button>
      <div><strong data-tip={directory || label}>{label}</strong>
        <small>{trackCount(total)} · {children.length ? children.length + (children.length === 1 ? ' subfolder' : ' subfolders') : 'Current folder'}
          {source && 'reused' in source && source.reused && ' · Saved index'}</small></div>
      {directory !== root && <button aria-label="Parent folder" data-tip="Parent folder"
        onClick={() => enter(directory.split('/').slice(0, -1).join('/'))}><ArrowUp /></button>}
      {refresh && <button aria-label="Refresh preview" data-tip="Refresh preview" onClick={refresh}><RefreshCw /></button>}
    </div>
    <div className="builder-filters">
      <div className="collection-search"><Search /><input aria-label="Filter tracks" maxLength={128} value={query}
        placeholder="Title, artist or path" onChange={e => change({ query: e.target.value })}
        onKeyDown={e => { if (e.key === 'Escape' && query) { e.preventDefault(); change({ query: '' }) } }} />
        {query && <button aria-label="Clear filter" onClick={() => change({ query: '' })}><X /></button>}
      </div>
      {!!formats.length && <Picker label="File format" value={format} change={format => change({ format })}
        items={[{ value: '', label: 'All formats' }, ...formats.map(([value, n]) => ({ value, label: value, detail: String(n) }))]} />}
    </div>
    {!!filenames.length && <div className="version-chips" role="group" aria-label="Repeated filenames">
      <button aria-pressed={!filename} onClick={() => change({ filename: '' })}>All names</button>
      {filenames.map(([value, n]) => <button key={value} aria-pressed={filename === value}
        data-tip={'Match filename “' + value + '”'} onClick={() => change({ filename: filename === value ? '' : value })}>
        <span>{value}</span><small>{n}</small>
      </button>)}
    </div>}
    <div className="builder-summary">
      <strong role="status">{trackCount(matches.length)}</strong>
      {!!children.length && <button aria-pressed={folders} onClick={() => { setFolders(!folders); resetPage() }}>
        <Folder />{folders ? 'Show tracks' : 'Browse folders'}
      </button>}
      {(format || filename || query) && <button onClick={() => enter(directory)}>Reset</button>}
    </div>
    <div ref={scroller} className="builder-preview" tabIndex={0} aria-label={folders ? 'Subfolders' : 'Matching tracks'} role="region">
      {folders ? children.slice(0, limit).map(([key, n]) => <button className="branch" key={key}
        onClick={() => enter((directory ? directory + '/' : '') + key)}>
        <Folder /><strong>{key}</strong><small>{trackCount(n)}</small><ChevronRight />
      </button>) : empty ? <p>No matches. Try another format or filename.</p> :
        matches.slice(0, limit).map(track => <PreviewTrack key={track.id} track={track} included={!creating && existing.has(track.id)} />)}
      {limit < (folders ? children : matches).length &&
        <button className="more-matches" onClick={() => setLimit(limit + pageSize)}>Show more</button>}
    </div>
    {source && <p className="builder-note">{source.skipped ? 'Some items could not be read. ' : ''}
      All {tracks.length.toLocaleString()} tracks go in Library. Only matches go in your playlist.</p>}
    <div className="builder-destination" role="group" aria-label="Playlist destination">
      <button aria-pressed={!creating} onClick={() => create(false)}><span>{list.name}</span></button>
      <button aria-pressed={creating} onClick={() => create(true)}><ListPlus />New playlist</button>
    </div>
    <form onSubmit={e => { e.preventDefault(); submit() }}>
      {creating ? <input aria-label="New playlist name" value={name ?? suggested} maxLength={40} onChange={e => setName(e.target.value)} />
        : <small>{skip ? skip + ' already in playlist' : 'No duplicates'}</small>}
      <button className="accent" disabled={disabled}>{creating ? 'Create with ' : 'Add '}{trackCount(count)}</button>
    </form>
    {creating && duplicate && <p className="builder-note" role="alert">Choose a different playlist name.</p>}
  </div>
}
