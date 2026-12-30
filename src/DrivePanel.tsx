import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronRight, Cloud, Folder, FolderOpen, HardDrive, Link2, RefreshCw } from 'lucide-react'
import { folderReading } from './loading'
import { LoadMeter } from './LoadMeter'
import { DriveError, driveRoot, getDriveFolder, listDrive, parseFolderLink, scanDrive,
  type DriveItem, type DriveLocation, type DrivePreview, type DriveSession } from './drive'
import { authorize, clientId, loadIdentity, validClient } from './driveAuth'
import { isLauncher, launcherOrigin } from './launcher'
import { PlaylistBuilder } from './PlaylistBuilder'
import type { DriveFolder, Profile } from './model'

const home: DriveLocation = { id: 'root', name: 'My Drive', mimeType: 'application/vnd.google-apps.folder' }
const shared: DriveLocation = { id: 'shared', name: 'Shared with me' }
const drives: DriveLocation = { id: 'drives', name: 'Shared drives' }
const help = 'https://github.com/dmoliveira/signalcrate-music-player/blob/main/docs/google-drive.md'

type Props = {
  profile: Profile
  session?: DriveSession
  reconnect?: DriveFolder
  subfolders: ReactNode
  back: () => void
  desktop: () => void
  connect: (session: DriveSession) => void
  disconnect: () => void
  save: (ids: string[], name?: string, source?: DrivePreview) => void
  refresh: (source: DrivePreview) => void
}

function SignIn({ connect, desktop, back, reconnect }: Pick<Props, 'connect' | 'desktop' | 'back' | 'reconnect'>) {
  const [id, setId] = useState(() => {
    try { return clientId || sessionStorage.getItem('signalcrate:google-client') || '' }
    catch { return clientId }
  })
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])
  async function signIn() {
    setError('')
    setBusy(true)
    try {
      // Keep requestAccessToken in a click handler so browsers allow its popup.
      if (!ready) {
        await loadIdentity()
        if (live.current) setReady(true)
      } else {
        const session = await authorize(id.trim())
        if (live.current) {
          // Only the public client identifier may survive a reload in this tab.
          if (!clientId) {
            try { sessionStorage.setItem('signalcrate:google-client', id.trim()) }
            catch { /* The connection is still usable without storage. */ }
          }
          connect(session)
        }
      }
    } catch (err) {
      if (live.current) setError(err instanceof DriveError ? err.message : 'Could not sign in. Check your client ID and try again.')
    } finally {
      if (live.current) setBusy(false)
    }
  }
  return <div className="drive-panel">
    {reconnect && <strong>Reconnect {reconnect.folder}</strong>}
    {!reconnect && <button className="choice drive-desktop" onClick={desktop}>
      <HardDrive /><div><strong>Drive for desktop</strong><small>Choose a folder in your mounted Google Drive</small></div><ChevronRight />
    </button>}
    {!reconnect && !isLauncher && <p>Choose Google Drive in Finder or File Explorer. If Open is disabled on your Mac, use the <a href={launcherOrigin + '/?add=folder'} target="_blank" rel="noreferrer">local launcher</a>.</p>}
    <div className="drive-access">
      <Cloud /><strong>Connect in your browser</strong>
      <p>Google asks for read-only access to your Drive. SignalCrate lists folders and scans the one you choose. Reconnect after reloading or when access expires.</p>
      {!clientId && <details className="drive-setup">
        <summary>Set up browser access</summary>
        <p>This site needs a Google web client ID for direct sign-in. Drive for desktop works with your existing Google account.</p>
        <label>Google OAuth web client ID
          <input value={id} disabled={busy} autoComplete="off" spellCheck={false} maxLength={240}
            placeholder="…apps.googleusercontent.com" onChange={event => setId(event.target.value)} />
        </label>
        <p>Use a web client registered for {location.origin}. <a href={help} target="_blank" rel="noreferrer">Setup guide</a></p>
      </details>}
      {error && <p role="alert">{error}</p>}
      {(clientId || validClient(id.trim())) && <button className="accent" disabled={busy} onClick={signIn}>
        {busy ? 'Connecting…' : ready ? 'Continue with Google' : 'Connect Google Drive'}
      </button>}
    </div>
    <button className="outline" onClick={back}><ArrowLeft />Back</button>
  </div>
}

function FolderBrowser({ session, profile, subfolders, back, disconnect, choose }: Pick<Props, 'profile' | 'subfolders' | 'back' | 'disconnect'> & {
  session: DriveSession; choose: (item: DriveItem) => void
}) {
  const [path, setPath] = useState<DriveLocation[]>([home])
  const parent = path.at(-1)!
  const [items, setItems] = useState<DriveItem[]>()
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [limit, setLimit] = useState(50)
  const linkRequest = useRef<AbortController>(null)
  useEffect(() => {
    const request = new AbortController()
    setError('')
    setItems(undefined)
    setLimit(50)
    void listDrive(session, parent, request.signal, true).then(result => {
      if (!request.signal.aborted) setItems(result)
    }).catch(err => {
      if (request.signal.aborted) return
      if (err instanceof DriveError && err.expired) disconnect()
      else setError(err instanceof DriveError ? err.message : 'Could not load folders. Check your connection.')
    })
    return () => { request.abort(); linkRequest.current?.abort() }
  }, [session, parent, retry])
  function enter(item: DriveLocation) {
    if (path.some(folder => folder.id === item.id)) return
    linkRequest.current?.abort()
    setPath([...path, item])
  }
  async function openLink() {
    const target = parseFolderLink(link)
    if (!target) return setError('Paste a Google Drive folder link.')
    linkRequest.current?.abort()
    const request = new AbortController()
    linkRequest.current = request
    setError('')
    try {
      const item = await getDriveFolder(session, target, request.signal)
      if (!request.signal.aborted) {
        setPath([item])
        setLink('')
      }
    } catch (err) {
      if (request.signal.aborted) return
      if (err instanceof DriveError && err.expired) disconnect()
      else setError(err instanceof DriveError ? err.message : 'Could not open this folder.')
    }
  }
  return <div className="drive-panel">
    <div className="drive-tabs">
      {[home, shared, drives].map(item => <button key={item.id} aria-pressed={path[0].id === item.id}
        onClick={() => setPath([item])}>{item.name}</button>)}
    </div>
    <div className="builder-path">
      <button aria-label="Parent folder" onClick={() => path.length > 1 ? setPath(path.slice(0, -1)) : back()}><ArrowLeft /></button>
      <div><strong>{parent.name}</strong><small>{path.map(folder => folder.name).join(' / ')}</small></div>
      <button aria-label="Refresh folders" onClick={() => setRetry(n => n + 1)}><RefreshCw /></button>
    </div>
    <div className="builder-preview drive-list" role="region" aria-label="Google Drive folders" tabIndex={0}>
      {items?.slice(0, limit).map(item => <button className="branch" key={item.id} onClick={() => enter(item)}>
        <Folder /><strong>{item.name}</strong>
        {profile.driveFolders?.some(root => root.id === item.id) && <small>In Library</small>}
        <ChevronRight />
      </button>)}
      {items && items.length > limit && <button className="more-matches" onClick={() => setLimit(n => n + 50)}>Show more</button>}
      {items?.length === 0 && <p>No subfolders here.</p>}
      {!items && !error && <p role="status">Loading folders…</p>}
    </div>
    {error && <p role="alert">{error}</p>}
    {subfolders}
    {'mimeType' in parent && <button className="accent" disabled={!items} onClick={() => choose(parent)}>
      <FolderOpen />Explore this folder
    </button>}
    <form onSubmit={event => { event.preventDefault(); void openLink() }}>
      <input aria-label="Google Drive folder link" autoComplete="off" placeholder="Paste a folder link" value={link}
        onChange={event => setLink(event.target.value)} />
      <button className="outline" disabled={!link.trim()}><Link2 />Open</button>
    </form>
    <button className="drive-disconnect" onClick={disconnect}>Disconnect Google Drive</button>
  </div>
}

function DriveScan({ session, item, profile, reconnect, save, refresh, back, disconnect, subfolders }: Props & {
  session: DriveSession; item?: DriveItem
}) {
  const [result, setResult] = useState<DrivePreview>()
  const folder = reconnect?.folder ?? item?.name ?? 'Google Drive'
  const [progress, setProgress] = useState(() => folderReading(folder))
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const recursive = profile.includeSubfolders
  useEffect(() => {
    const request = new AbortController()
    const { signal } = request
    setError('')
    setResult(undefined)
    setProgress(folderReading(folder))
    async function load() {
      const root = await getDriveFolder(session, item ?? reconnect ?? home, signal)
      const source = await scanDrive(session, root, reconnect ?? driveRoot(profile, root), recursive, signal,
        (n, count, total, path) => { if (!signal.aborted) setProgress(folderReading(folder, n, count, total, path)) })
      if (signal.aborted) return
      if (reconnect && source.tracks.length) refresh(source)
      else setResult(source)
    }
    void load().catch(err => {
      if (signal.aborted) return
      if (err instanceof DriveError && err.expired) disconnect()
      else setError(err instanceof DriveError ? err.message : 'Could not scan Google Drive. Check your connection.')
    })
    return () => request.abort()
  }, [session, item, reconnect, recursive, attempt])
  const retry = () => setAttempt(n => n + 1)
  if (result?.tracks.length) return <PlaylistBuilder profile={profile} source={result} save={save} back={back} refresh={retry} />
  return <div className="folder-loader">
    <Cloud /><strong>{folder}</strong>
    {error || result ? <p role={error ? 'alert' : 'status'}>{error || (recursive ? 'No playable audio found in this folder.' :
      'No tracks at the top level. Enable Include subfolders to scan inside.')}</p> : <LoadMeter task={progress} />}
    {result && subfolders}
    <div>
      <button className="outline" onClick={back}>{result || error ? 'Back' : 'Cancel scan'}</button>
      {(error || result) && <button className="accent" onClick={retry}><RefreshCw />Retry</button>}
    </div>
  </div>
}

export function DrivePanel(props: Props) {
  const [item, choose] = useState<DriveItem>()
  if (!props.session) return <SignIn {...props} />
  if (item || props.reconnect) return <DriveScan {...props} session={props.session} item={item}
    back={() => { if (props.reconnect) props.back(); else choose(undefined) }} />
  return <FolderBrowser {...props} session={props.session} choose={choose} />
}
