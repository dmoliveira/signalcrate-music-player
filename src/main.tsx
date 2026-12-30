import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Cloud, Radio, Search, AppWindow, ArrowDownAZ, LibraryBig, Download, Upload, Disc3, ChevronDown, CircleHelp, Clock, Copy, Dock, Pencil, FolderOpen, HardDrive, Heart, ListMusic, Maximize2, Minimize2, Music,
  Palette, Pause, Play, RefreshCw, Repeat, Repeat1, Shuffle, SkipBack, SkipForward,
  SlidersHorizontal, Trash2, UserRound, Volume2, VolumeX, X
} from 'lucide-react'
import { usePointer } from './cursor'
import { registerStreams } from './stream'
import { exportM3U, importM3U, playlistLimit } from './m3u'
import { ListeningRoom } from './ListeningRoom'
import { BrowseMusic } from './Browser'
import { LoopControls } from './LoopControls'
import { ProfileBackup } from './ProfileBackup'
import { CachePanel } from './CachePanel'
import { Equalizer, SpacePanel } from './Equalizer'
import { Backdrop, shine } from './Materials'
import { Hints, Picker } from './Controls'
import { SkinGallery } from './Skins'
import { MiniPlayer, usePopout } from './Popout'
import { Meter, TrackTitle } from './Display'
import { Progress } from './Progress'
import { LoadMeter } from './LoadMeter'
import { folderReading, type Reading } from './loading'
import type { Progress as ScanProgress } from './manifest'
import { OnlinePanel } from './OnlinePanel'
import { rainwave, rainwavePage } from './rainwave'
import { droppedLink, listLimit, stationDraft, type OnlineDraft } from './online'
import { Jump } from './JumpPanel'
import { Jacket } from './Jacket'
import { collect, folderPicker, getFolder, saveFolder, scan, scanDropped, type Folder } from './files'
import { chooseMountedFolder, connectLauncher, hasLauncherSession, isLauncher, launcherOrigin, readMountedFolder, rememberLauncher, stopLauncher } from './launcher'
import { formatTime, mergeTracks, newProfile, nextVisual, speeds, type Profile, type Track, type DriveFolder } from './model'
import { LibraryConflict, readLibrary, saveLibrary, type Library } from './storage'
import { usePlayback, type AudioSource, type UpdateProfile } from './playback'
import { addToPlaylist, deletePlaylist, enqueue, toggleFavorite, toggleShuffle, updateList } from './queue'
import { Playlist } from './Playlist'
import { DrivePanel } from './DrivePanel'
import { revokeDrive } from './driveAuth'
import type { DrivePreview, DriveSession } from './drive'
import { SourceStatus, type ScanInfo } from './SourceStatus'
import { AddMusic } from './AddMusic'
import { MountedPreview, PlaylistBuilder, type Preview } from './PlaylistBuilder'
import { fileType, restoreSources, saveSelection, trackContext, trackCount } from './catalog'
import { version } from '../package.json'
import '@fontsource-variable/manrope'
import './style.css'
import './motion.css'
import './controls.css'
import './skins.css'
import './room.css'
import './materials.css'
import './browse.css'
import './cache.css'
import './aurora.css'
import './library.css'
import './online.css'
import './studio.css'

const release = 'https://github.com/dmoliveira/signalcrate-music-player'
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
registerStreams()

function App({ initial }: { initial: Library }) {
  const [library, setLibrary] = useState(initial)
  const [error, setError] = useState('')
  const [adjusting, setAdjusting] = useState(false)
  const [reduced, setReduced] = useState(motionPreference.matches)
  useEffect(() => {
    const change = () => setReduced(motionPreference.matches)
    motionPreference.addEventListener('change', change)
    return () => motionPreference.removeEventListener('change', change)
  }, [])
  const active = library.profiles.find(profile => profile.id === library.active)!
  useLayoutEffect(() => {
    // A range drag can emit dozens of updates. Persist the final value once on release.
    if (adjusting) return
    let cancelled = false
    void saveLibrary(library).then(() => {
      if (!cancelled) setError('')
    }).catch(reason => {
      if (!cancelled) setError(reason instanceof LibraryConflict
        ? 'Another tab saved changes. Back up this tab in Profiles before reloading the saved library.'
        : 'Browser storage is unavailable. Back up your profile before closing this tab.')
    })
    return () => { cancelled = true }
  }, [library, adjusting])
  const update = useCallback<UpdateProfile>(changes => {
    setLibrary(prev => ({
      ...prev, profiles: prev.profiles.map(profile => {
        if (profile.id !== active.id) return profile
        return typeof changes === 'function' ? changes(profile) : { ...profile, ...changes }
      })
    }))
  }, [active.id])
  function create(name: string, copy?: Profile) {
    const profile = copy ? { ...copy, name } : newProfile(name)
    setLibrary(prev => ({ active: copy ? prev.active : profile.id, profiles: [...prev.profiles, profile] }))
  }
  const motion = active.animations === 'always' || (active.animations === 'system' && !reduced)
  const cursors = usePointer(active.skin, active.themedCursor, motion)
  function beginDrag(event: React.PointerEvent<HTMLElement>) {
    const control = event.target as Element
    if (!control.matches('input[type=range]:enabled')) return
    const win = control.ownerDocument.defaultView!
    function finish() {
      setAdjusting(false)
      win.removeEventListener('pointerup', finish)
      win.removeEventListener('pointercancel', finish)
      win.removeEventListener('blur', finish)
    }
    setAdjusting(true)
    win.addEventListener('pointerup', finish)
    win.addEventListener('pointercancel', finish)
    win.addEventListener('blur', finish)
  }
  return <main style={cursors} onPointerDownCapture={beginDrag} data-skin={active.skin} data-motion={motion}
    data-finish={active.finish} data-cursor={active.themedCursor}>
    {active.finish === 'Glass' && <Backdrop />}
    <Hints />
    <Deck key={active.id} profile={active} update={update} profiles={library.profiles} motion={motion}
      select={id => setLibrary(prev => ({ ...prev, active: id }))} create={create} error={error} />
  </main>
}

type Props = {
  profile: Profile
  update: UpdateProfile
  profiles: Profile[]
  select: (id: string) => void
  create: (name: string, copy?: Profile) => void
  error: string
  motion: boolean
}

const titles = {
  drive: 'Google Drive', builder: 'Build a playlist', preview: 'Explore folder', music: 'Add music', online: 'Radio & streams', jump: 'Jump to track', browse: 'Browse music', profiles: 'Profiles', skins: 'Skins', space: 'Acoustic space', sources: 'Music sources', help: 'Using SignalCrate',
  playlist: 'New playlist', rename: 'Rename playlist', cache: 'Playback cache', playback: 'Playback',
  track: 'Track details', add: 'Add to playlist', organize: 'Organize playlist',
  delete: 'Delete playlist?', duplicate: 'Duplicate playlist', import: 'Import playlist'
}

function Deck({ profile: p, update, profiles, select, create, error, motion }: Props) {
  const [room, setRoom] = useState(false)
  const [imported, setImported] = useState<ReturnType<typeof importM3U> & { radio?: OnlineDraft }>()
  const [onlineDraft, setOnlineDraft] = useState<OnlineDraft>()
  const playlistInput = useRef<HTMLInputElement>(null)
  const [modal, setModal] = useState<keyof typeof titles>()
  const [previewFolder, setPreviewFolder] = useState('')
  const [launcherError, setLauncherError] = useState(false)
  const [mounted, setMounted] = useState<string[]>([])
  useEffect(() => {
    if ((modal !== 'music' && modal !== 'sources') || !isLauncher) return
    setLauncherError(false)
    const request = new AbortController()
    setMounted([])
    void connectLauncher(request.signal, false).then(({ folders }) => {
      if (!request.signal.aborted) setMounted(folders)
    }).catch(() => { if (!request.signal.aborted) setLauncherError(true) })
    return () => request.abort()
  }, [modal])
  useEffect(() => {
    // A dropped or imported address can be a one-time link. Release the
    // draft as soon as the modal has been dismissed.
    if (modal !== 'online') setOnlineDraft(undefined)
    if (modal !== 'import') setImported(undefined)
  }, [modal])
  const [notice, setNotice] = useState('')
  const [drive, setDrive] = useState<DriveSession>()
  const [driveTarget, setDriveTarget] = useState<DriveFolder>()
  const [localName, setLocalName] = useState('')
  const [scans, setScans] = useState(new Map<string, ScanInfo>())
  function recordScan(name: string, { scannedAt, skipped, reused, failed }: ScanInfo) {
    setScans(previous => new Map(previous).set(name, { scannedAt, skipped, reused, failed }))
  }
  const localLibrary = useRef('')
  const mountedNames = useRef(new Set<string>())
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState<Reading>()
  const scanRequest = useRef<AbortController>(null)
  const [available, setAvailable] = useState(new Set<string>())
  const [saved, setSaved] = useState(new Set<string>())
  const [pending, setPending] = useState<string[]>([])
  const { popup, open: pop, dock } = usePopout(setNotice)
  const [details, setDetails] = useState<Track>()
  const [dragging, setDragging] = useState(false)
  const files = useRef(new Map<string, AudioSource>())
  const folders = useRef(new Map<string, Folder>())
  const fileInput = useRef<HTMLInputElement>(null)
  const directoryInput = useRef<HTMLInputElement>(null)
  const reconnectFolder = useRef<string | undefined>(undefined)
  function pickDirectory(name?: string) {
    reconnectFolder.current = name
    directoryInput.current?.click()
  }
  const list = p.lists.find(item => item.id === p.list)!

  function openDrive(target?: DriveFolder) {
    setDriveTarget(target)
    setModal('drive')
  }
  function unavailable(track: Track) {
    setRoom(false)
    files.current.delete(track.id)
    setAvailable(new Set(files.current.keys()))
    setNotice('Reconnect ' + track.source + ' to play ' + track.title + '.')
    setModal('sources')
  }
  const playback = usePlayback({ profile: p, update, sources: files.current, unavailable, notify: setNotice })
  const { track, index, duration, position, playing, buffering, cover, engine, cache, timer, online } = playback

  useEffect(() => {
    let mounted = true
    if (isLauncher && new URLSearchParams(location.search).get('add') === 'folder') {
      history.replaceState(history.state, '', location.pathname)
      setModal('music')
    } else if (hasLauncherSession()) void openLocalLibrary('restore')
    for (const name of p.folders) {
      if (p.driveFolders?.some(root => root.folder === name)) continue
      void getFolder(p.id, name).then(async handle => {
        if (!mounted || !handle) return
        folders.current.set(name, handle)
        setSaved(prev => new Set(prev).add(name))
        if (await handle.queryPermission({ mode: 'read' }) !== 'granted') return
        const result = await scan(handle, p.includeSubfolders)
        if (!mounted || folders.current.get(name) !== handle) return
        for (const [id, file] of result.handles) files.current.set(id, file)
        setAvailable(new Set(files.current.keys()))
      }).catch(() => {
        if (mounted) setNotice('Reconnect ' + name + ' to access its files.')
      })
    }
    return () => {
      mounted = false
      scanRequest.current?.abort()
    }
  }, [p.id])

  useEffect(() => { if (!track) setRoom(false) }, [track])
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (modal || room || event.defaultPrevented || event.altKey || event.isComposing) return
      if (event.ctrlKey || event.metaKey) {
        if (!event.repeat && event.key.toLowerCase() === 'k' && p.tracks.length) {
          event.preventDefault()
          setModal('jump')
        }
        return
      }
      if (!event.repeat && !(event.target as Element)?.closest?.('input:not([type=range])') &&
          playback.regionKey(event.key)) { event.preventDefault(); return }
      if (event.target instanceof Element && event.target.closest('input, [role=combobox][aria-expanded=true]')) return
      if (!event.repeat && event.key.toLowerCase() === 'j' && p.tracks.length) {
        event.preventDefault()
        setModal('jump')
        return
      }
      if (!event.repeat && event.key.toLowerCase() === 'r') {
        event.preventDefault()
        setModal('online')
        return
      }
      if (event.key.toLowerCase() === 'b' && p.tracks.length && !event.repeat) {
        setModal('browse')
        return
      }
      if (event.key.toLowerCase() === 'v' && track && !event.repeat) {
        setRoom(true)
        return
      }
      if (event.key === '/' && p.tracks.length) {
        event.preventDefault()
        if (p.compact || !p.showQueue) update({ compact: false, showQueue: true })
        requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.search input')?.focus())
        return
      }
      if (event.target instanceof Element && event.target.closest('button, a')) return
      if (event.code === 'Space') {
        event.preventDefault()
        void playback.playPause()
      } else if (event.key === 'ArrowRight') playback.seek(position + 5)
      else if (event.key === 'ArrowLeft') playback.seek(position - 5)
      else if (event.key.toLowerCase() === 'm') update({ muted: !p.muted })
      else if (event.key.toLowerCase() === 'n') playback.step(1)
      else if (event.key.toLowerCase() === 'p') playback.step(-1)
      else if (event.key.toLowerCase() === 'f' && track && !online) update(prev => toggleFavorite(prev, track.id))
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })

  function downloadPlaylist() {
    try {
      const data = exportM3U(list, index)
      const link = document.createElement('a')
      const url = URL.createObjectURL(new Blob([data], { type: 'audio/x-mpegurl;charset=utf-8' }))
      link.href = url
      link.download = list.name.replace(/[^\p{L}\p{N} ._-]/gu, '_') + '.m3u8'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      setNotice('Could not export this playlist. Check that the filenames have no line breaks.')
    }
    setModal(undefined)
  }
  async function readPlaylist(file: File) {
    try {
      if (!/\.(?:m3u8?|pls)$/i.test(file.name) || file.size > playlistLimit) {
        setNotice('Choose an M3U or M3U8 playlist up to 4 MiB or a PLS list up to 256 KiB.')
        setModal(undefined)
        return
      }
      const pls = /\.pls$/i.test(file.name)
      const text = pls && file.size > listLimit ? '' : await file.text()
      const links = pls || /^\s*(?:https?:\/\/|#EXT-X-)/im.test(text)
      const draft = links ? stationDraft(text, file.size) : undefined
      if (draft && (pls || /^\s*#EXT-X-/im.test(text) || text.split(/\r\n?|\n/).every(line =>
        !line.trim() || /^\s*(?:#|;|https?:\/\/)/i.test(line)))) {
        setOnlineDraft(draft)
        setModal('online')
        return
      }
      const result = importM3U(text, p.tracks)
      if (!result.name) result.name = file.name.replace(/\.m3u8?$/i, '').trim().slice(0, 40) || 'Imported playlist'
      setImported({ ...result, radio: draft?.preview ? draft : undefined })
      setModal('import')
    } catch {
      setNotice('Could not read the playlist. Check that the file is available.')
      setModal(undefined)
    }
  }
  function addFiles(input: File[], autoplay = true, reconnect?: string) {
    if (!input.length) return
    const folder = input[0].webkitRelativePath?.split('/')[0] || undefined
    if (folder && p.driveFolders?.some(root => root.folder === folder)) {
      setNotice('This folder name is already used by Google Drive. Choose a different folder.')
      return
    }
    if (reconnect && folder !== reconnect) {
      setNotice('Choose the folder named ' + reconnect + ' to reconnect it.')
      return
    }
    const entries = collect(input, folder, p.includeSubfolders)
    if (!entries.length) {
      setNotice(folder && !p.includeSubfolders ? 'No audio in this folder. Enable Include subfolders and try again.' : 'No supported audio files found.')
      return
    }
    for (const { file, track } of entries) files.current.set(track.id, file)
    setAvailable(new Set(files.current.keys()))
    const tracks = entries.map(item => item.track)
    update(prev => {
      const merged = mergeTracks(prev, tracks, folder, p.includeSubfolders)
      return !reconnect && folder && prev.folders.includes(folder) ? addToPlaylist(merged, p.list, tracks.map(item => item.id)) : merged
    })
    setNotice('')
    setModal(undefined)
    if (autoplay && !online && !folder && !p.current && !list.tracks.length) {
      void playback.playImported(mergeTracks(p, tracks, folder, p.includeSubfolders), tracks[0])
    }
  }
  function addFolder(name: string, result: { tracks: Track[]; handles: Map<string, AudioSource>; skipped?: number; drive?: DriveFolder }, preview = false, destination?: string) {
    if (p.driveFolders?.some(root => root.folder === name) && !result.drive) {
      setNotice('This folder name is already used by Google Drive. Choose a different folder.')
      return false
    }
    if (!result.tracks.length) {
      setNotice(p.includeSubfolders
        ? 'No supported audio files found. Your playlist is unchanged.'
        : 'No audio in this folder. Enable Include subfolders and try again.')
      return false
    }
    if (!preview && !result.skipped) {
      for (const track of p.tracks) {
        if (track.folder !== name || result.handles.has(track.id)) continue
        if (p.includeSubfolders || track.path.split('/').length <= 2) files.current.delete(track.id)
      }
    }
    for (const [id, file] of result.handles) files.current.set(id, file)
    setAvailable(new Set(files.current.keys()))
    update(prev => {
      const merged = mergeTracks(prev, result.tracks, name, p.includeSubfolders, preview || !!result.skipped, destination ?? prev.list)
      return destination ? addToPlaylist(merged, destination, result.tracks.map(track => track.id)) : merged
    })
    if (destination) setModal(current => current === 'sources' ? undefined : current)
    setNotice(result.skipped ? 'Some items could not be read. Previous playlist entries were kept.' : '')
    return true
  }
  function scanProgress(request: AbortController, folder: string): ScanProgress {
    const started = Date.now()
    return (folders, tracks, total, path) => {
      if (!request.signal.aborted) setReading({ ...folderReading(folder, folders, tracks, total, path), started })
    }
  }
  function cancelScan() {
    scanRequest.current?.abort()
    scanRequest.current = null
    setBusy(false)
    setReading(undefined)
    setNotice('Scan stopped. You can refresh the folder in Music sources.')
  }
  function disconnectDrive(expired = false) {
    if (!drive) return
    if (!expired) revokeDrive(drive)
    if (p.current && index.get(p.current)?.driveFile && !online) {
      playback.rememberPosition()
      playback.release()
    }
    playback.engine.current?.stream.clear()
    for (const [id, file] of files.current) {
      if (typeof file !== 'string' && 'kind' in file && file.kind === 'drive') files.current.delete(id)
    }
    setAvailable(new Set(files.current.keys()))
    setDrive(undefined)
    setModal('sources')
    setNotice(expired ? 'Google Drive access expired. Reconnect to continue.' : 'Google Drive disconnected.')
  }
  useEffect(() => {
    if (!drive) return
    const timer = window.setTimeout(() => disconnectDrive(true), Math.max(0, drive.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [drive, p.current, online])
  function refreshDrive(source: DrivePreview) {
    addFolder(source.folder, source, !!source.skipped)
    recordScan(source.folder, source)
    setModal('sources')
  }
  function saveBuiltList(ids: string[], name?: string, source?: Preview | DrivePreview) {
    if (source && 'drive' in source) {
      for (const [id, file] of source.handles) files.current.set(id, file)
      setAvailable(new Set(files.current.keys()))
      recordScan(source.folder, source)
    } else if (source) {
      rememberLauncher()
      localLibrary.current = source.library
      for (const [id, url] of source.handles) files.current.set(id, url)
      mountedNames.current.add(source.folder)
      setAvailable(new Set(files.current.keys()))
      setLocalName(source.folder)
      recordScan(source.folder, source)
    }
    const present = new Set(list.tracks)
    const count = name ? ids.length : ids.filter(id => !present.has(id)).length
    update(prev => saveSelection(prev, ids, name, source))
    setNotice(name ? 'Created “' + name + '” with ' + trackCount(count) + '.' :
      'Added ' + trackCount(count) + ' to “' + list.name + '”.')
    setModal(undefined)
  }
  async function openLocalLibrary(mode: 'choose' | 'add' | 'restore' | 'refresh', selected?: string) {
    if (!isLauncher || busy) return
    const request = new AbortController()
    scanRequest.current = request
    setBusy(true)
    setNotice('')
    setReading({ label: 'Connecting to folder', item: selected })
    try {
      const { library, libraries, folders: names, initial } = await connectLauncher(request.signal)
      const choose = mode === 'choose'
      localLibrary.current = library
      if (choose) setReading({ label: 'Choose a folder on your Mac' })
      const urls = choose ? [await chooseMountedFolder(library, request.signal)] :
        selected ? [libraries[names.indexOf(selected)]] :
          restoreSources(names, p.folders, initial)
            .filter(name => !p.driveFolders?.some(root => root.folder === name))
            .map(name => libraries[names.indexOf(name)])
      if (choose && !urls[0]) return
      if (selected && !urls[0]) throw new Error('Folder disconnected')
      const destination = (choose && !selected) || mode === 'add' ? p.list : undefined
      const failures: string[] = []
      async function readSource(url: string | undefined) {
        const name = names[libraries.indexOf(url ?? '')] || 'Selected folder'
        if (!url || request.signal.aborted) return
        try {
          if (p.includeSubfolders && (choose || (!p.tracks.length && mode !== 'refresh'))) {
            // Expose top-level songs immediately while the rest of the share is being read.
            const preview = await readMountedFolder(url, false, request.signal, true, scanProgress(request, name))
            if (request.signal.aborted) return
            if (choose && selected && preview.folder !== selected) { setNotice('Choose the folder named ' + selected + ' to reconnect.'); return }
            if (preview.tracks.length) {
              addFolder(preview.folder, preview, true, destination)
              mountedNames.current.add(preview.folder)
              setLocalName(preview.folder)
            }
          }
          setReading(folderReading(name))
          const result = await readMountedFolder(url, p.includeSubfolders, request.signal, mode === 'restore', scanProgress(request, name))
          if (request.signal.aborted) return
          if (choose && selected && result.folder !== selected) { setNotice('Choose the folder named ' + selected + ' to reconnect.'); return }
          // A reused index can restore access but is never proof a track has disappeared.
          if (addFolder(result.folder, result, result.reused, destination)) {
            mountedNames.current.add(result.folder)
            setLocalName(result.folder)
            recordScan(result.folder, result)
          }
        } catch {
          if (request.signal.aborted) return
          recordScan(name, { failed: true })
          failures.push(name)
        }
      }
      // A blocked source should not postpone the other volume. Keep the
      // number of in-flight scans bounded for large launcher sessions.
      for (let i = 0; i < urls.length && !request.signal.aborted; i += 2) {
        await Promise.all(urls.slice(i, i + 2).map(readSource))
      }
      if (!request.signal.aborted && failures.length) setNotice('Could not scan ' + failures.join(', ') + '. Check the mounted share and refresh in Music sources.')
    } catch {
      if (!request.signal.aborted) {
        setNotice('Check the mounted share, use a unique folder name and reopen the latest SignalCrate.command.')
      }
    } finally {
      if (!request.signal.aborted) {
        scanRequest.current = null
        setBusy(false)
        setReading(undefined)
      }
    }
  }
  async function disconnect() {
    try {
      await stopLauncher(localLibrary.current)
      playback.rememberPosition()
      playback.release()
      for (const [id, file] of files.current) {
        if (typeof file === 'string') files.current.delete(id)
      }
      setAvailable(new Set(files.current.keys()))
      setLocalName('')
      setScans(new Map())
      mountedNames.current.clear()
      localLibrary.current = ''
      setModal(undefined)
      setNotice('Local launcher stopped. Open SignalCrate.command to listen again.')
    } catch {
      setNotice('The launcher is unavailable. Check the local connection.')
    }
  }
  async function dropMusic(data: DataTransfer) {
    if (busy) return
    const input = Array.from(data.files)
    if (!input.length && data.types.includes('text/uri-list')) {
      const link = droppedLink(data.getData('text/uri-list'))
      if (link) {
        setOnlineDraft({ link })
        setModal('online')
      } else setNotice('Drop an HTTPS station, track or website link without a login.')
      return
    }
    // Capture entries during the drop event, before the browser revokes access.
    const entries = Array.from(data.items, item => item.webkitGetAsEntry?.())
    const dirs = entries.filter((item): item is FileSystemDirectoryEntry => !!item?.isDirectory)
    if (!dirs.length) {
      if (input.length === 1 && /\.(?:m3u8?|pls)$/i.test(input[0].name)) void readPlaylist(input[0])
      else if (input.length) addFiles(input)
      return
    }
    setBusy(true)
    const request = new AbortController()
    scanRequest.current = request
    try {
      for (const dir of dirs) {
        const result = await scanDropped(dir, p.includeSubfolders, scanProgress(request, dir.name), request.signal)
        if (request.signal.aborted) return
        addFolder(dir.name, result, false, p.list)
      }
      const songs = input.filter((_, index) => entries[index]?.isFile)
      if (songs.length) addFiles(songs, false)
    } catch {
      if (!request.signal.aborted) setNotice('This folder could not be read. Check the share or try the browser folder picker.')
    } finally {
      if (scanRequest.current === request) {
        scanRequest.current = null
        setReading(undefined)
        setBusy(false)
      }
    }
  }
  function addDirectory() {
    if (busy) return
    if (isLauncher && /Mac/.test(navigator.platform)) void openLocalLibrary('choose')
    else void importFolder()
  }
  async function importFolder(name?: string) {
    const driveRoot = p.driveFolders?.find(root => root.folder === name)
    if (driveRoot) return openDrive(driveRoot)
    if (isLauncher && name && mounted.includes(name)) return openLocalLibrary('refresh', name)
    if (isLauncher && name && !folders.current.has(name) && /Mac/.test(navigator.platform)) {
      return openLocalLibrary('choose', name)
    }
    if (!folderPicker || (name && !folders.current.has(name))) {
      pickDirectory(name)
      return
    }
    setBusy(true)
    const request = new AbortController()
    try {
      let handle = name ? folders.current.get(name) : undefined
      if (!handle) handle = await folderPicker({ mode: 'read' })
      if (name && handle.name !== name) {
        setNotice('Choose the folder named ' + name + ' to reconnect it.')
        return
      }
      if (await handle.requestPermission({ mode: 'read' }) !== 'granted') {
        setNotice('Allow read access to the folder to play its music.')
        return
      }
      const previous = folders.current.get(handle.name)
      if (previous && previous !== handle && !await previous.isSameEntry(handle)) {
        setNotice('A different folder already uses this name. Choose a uniquely named folder.')
        return
      }
      scanRequest.current = request
      const result = await scan(handle, p.includeSubfolders, scanProgress(request, handle.name), request.signal)
      if (request.signal.aborted) return
      scanRequest.current = null
      setReading(undefined)
      if (!addFolder(handle.name, result, false, name ? undefined : p.list)) return
      recordScan(handle.name, { scannedAt: Date.now(), skipped: result.skipped })
      folders.current.set(handle.name, handle)
      try {
        await saveFolder(p.id, handle)
        setSaved(prev => new Set(prev).add(handle.name))
      } catch {
        setNotice('Folder access lasts for this session. Choose the folder again after reloading.')
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setNotice('Folder unavailable. Check the connection or use the Mac launcher in Music sources.')
      }
    } finally {
      if (!request.signal.aborted) {
        scanRequest.current = null
        setReading(undefined)
        setBusy(false)
      }
    }
  }
  function addName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    if (!name) return
    if (modal === 'profiles') {
      playback.rememberPosition()
      create(name)
    } else if (modal === 'rename') {
      update({ lists: p.lists.map(item => item.id === p.list ? { ...item, name } : item) })
    } else {
      const id = crypto.randomUUID()
      const tracks = modal === 'add' ? pending : modal === 'duplicate' ? [...list.tracks] :
        modal === 'playlist' && new FormData(event.currentTarget).has('populate') ? [...list.tracks] :
        modal === 'import' && imported ? imported.ids.filter(key => index.has(key)) : []
      update({ list: id, lists: [...p.lists, { id, name, tracks }], showQueue: true, compact: false })
    }
    setModal(undefined)
  }
  function sortList(field: 'title' | 'artist' | 'path') {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
    const ids = [...list.tracks].sort((a, b) => {
      const left = index.get(a)
      const right = index.get(b)
      return collator.compare(left?.[field] || '', right?.[field] || '')
        || collator.compare(left?.title || '', right?.title || '')
    })
    update(prev => updateList(prev, ids))
    setModal(undefined)
  }
  const inputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    if (event.target === fileInput.current && files.length === 1 && /\.(?:m3u8?|pls)$/i.test(files[0].name)) void readPlaylist(files[0])
    else if (event.target === directoryInput.current) {
      addFiles(files, false, reconnectFolder.current)
      reconnectFolder.current = undefined
    } else addFiles(files)
    event.target.value = ''
  }
  const subfolders = <label className="folder-setting">
    <input type="checkbox" checked={p.includeSubfolders} disabled={busy}
      onChange={event => update({ includeSubfolders: event.target.checked })} />
    Include subfolders
  </label>
  const settings = (title: string, icon: ReactNode, pressed: boolean, action: () => void, disabled = false) =>
    <button disabled={disabled} aria-label={title} data-tip={title} aria-pressed={pressed} onClick={action}>{icon}</button>
  const connect = isLauncher && !localName
  const scanStatus = reading ?? { label: 'Waiting for folder access' }
  const scanMeter = <LoadMeter task={scanStatus}>
    {scanRequest.current && <button aria-label="Cancel scan" data-tip="Cancel scan" onClick={cancelScan}><X /></button>}
  </LoadMeter>
  const favorite = track && p.favorites.includes(track.id)
  const deckStyle = (p.compact ? ' compact' : '') + (p.showQueue ? '' : ' single') + (dragging ? ' dragging' : '')
  return <div className={'deck' + deckStyle}
    onPointerMove={motion && (p.finish === 'Glass' || p.finish === 'Titanium') ? shine : undefined}
    onClickCapture={event => {
      // React also delivers clicks from the detached player through this tree.
      const el = (event.target as Element).closest<HTMLElement>('button, [role=option], [data-sound]')
      if (!el || el.matches('[aria-label=Mute], [aria-label=Unmute], :disabled')) return
      if (el.dataset.sound ? !p.taps : p.taps) {
        playback.tap((el.dataset.finish as Profile['finish']) || p.finish)
      }
    }}
    onDragOver={event => {
      event.preventDefault()
      if (event.dataTransfer.types.includes('Files')) setDragging(true)
    }}
    onDragLeave={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
    }}
    onDrop={event => {
      event.preventDefault()
      setDragging(false)
      if (event.dataTransfer.files.length || event.dataTransfer.items.length) void dropMusic(event.dataTransfer)
    }}>
    <input hidden ref={fileInput} type="file" multiple accept="audio/*,.mp3,.flac,.m4a,.wav,.ogg,.opus,.m3u,.m3u8,.pls" onChange={inputChange} />
    <input hidden ref={directoryInput} type="file" multiple {...{ webkitdirectory: '' }} onChange={inputChange} />
    <input hidden type="file" accept=".m3u,.m3u8,.pls" ref={playlistInput} onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file) void readPlaylist(file)
    }} />
    {room && track && <ListeningRoom profile={p} update={update} playback={playback} motion={motion} close={() => setRoom(false)} />}
    {popup && <MiniPlayer win={popup} dock={dock} playback={playback} profile={p} update={update} motion={motion} />}
    <header className={playing ? 'on-air' : ''}>
      <h1 className="brand">
        <span aria-hidden="true" className="logo-bars"><i /><i /><i /><i /><i /></span>
        SignalCrate
      </h1>
      {!!p.tracks.length && <button className="jump-launch" aria-label="Jump to track" data-tip="Jump to track · J"
        aria-keyshortcuts="J Control+K Meta+K" onClick={() => setModal('jump')}><Search />Jump to track <kbd>J</kbd></button>}
      <button className="profile" onClick={() => setModal('profiles')}><UserRound /><span>{p.name}</span><ChevronDown /></button>
      <button data-tip="Skins" aria-label="Skins" onClick={() => setModal('skins')}><Palette /></button>
      <button data-tip="Help" aria-label="Help" onClick={() => setModal('help')}><CircleHelp /></button>
      <button data-tip={popup ? 'Dock player' : 'Pop out player'} aria-label={popup ? 'Dock player' : 'Pop out player'}
        aria-pressed={!!popup} onClick={popup ? dock : pop}>{popup ? <Dock /> : <AppWindow />}</button>
      <button data-tip={p.compact ? 'Expand player' : 'Compact player'} aria-label={p.compact ? 'Expand player' : 'Compact player'}
        onClick={() => update({ compact: !p.compact })}>
        {p.compact ? <Maximize2 /> : <Minimize2 />}
      </button>
    </header>
    <div className="console">
      <section className={'panel player' + (playing ? ' on-air' : '')} aria-label="Player">
        <div className="screen">
          <button className="art" aria-label={track ? 'Now playing details' : 'Add music'} data-tip={track ? 'Now playing details' : 'Add music'} onClick={() => {
            if (online) setModal('online')
            else if (track) { setDetails(track); setModal('track') }
            else setModal('music')
          }}>
            <Jacket key={track?.id} path={p.illustrated ? track?.path : undefined} cover={cover} />
          </button>
          <div className="track-info">
            {track && <div key={track.id} className="track-status">
              <i />{buffering ? 'Buffering' : playing ? 'Now playing' : 'Paused'}
              <span>{online ? online.live ? 'Live' : 'Stream' : fileType(track)}</span>
            </div>}
            <div className="track-top">
              <TrackTitle title={track?.title || 'Choose your music'} />
              {online ? <button aria-label="Manage current stream" data-tip="Manage current stream" onClick={() => setModal('online')}>
                <Radio /></button> : track && settings('Favorite current track', <Heart fill={favorite ? 'currentColor' : 'none'} />,
                !!favorite, () => update(prev => toggleFavorite(prev, track.id)))}
            </div>
            <span className="source">{buffering ? online?.status === 'connecting' ? 'Connecting…' : 'Buffering…'
              : online?.item.url === rainwave.url ? 'OC ReMix · ' + (online.track.artist || 'Rainwave')
              : online ? (online.direct ? 'Direct · ' : online.live ? 'Radio · ' : 'Online · ') + online.track.source : track
              ? trackContext(track)
              : 'Files, network folders and radio'}</span>
            <button className="visual" aria-label="Switch visualizer" data-tip={'Show ' + nextVisual(p.visual)}
              onClick={() => update({ visual: nextVisual(p.visual) })}>
              <span aria-hidden="true" className={'tape ' + (!track ? 'idle' : buffering ? 'buffering' : playing ? 'playing' : 'paused')}
                style={{ backgroundImage: 'url(./tape-states.webp)', '--speed': p.rate } as CSSProperties}>
                <i className="reel left" /><i className="reel right" />
              </span>
              <Meter player={engine.current} analyzer={playing && !room && !online?.direct ? engine.current?.analyzer : undefined} visual={p.visual} motion={motion} skin={p.skin} />
            </button>
          </div>
        </div>
        <Progress profile={p} playback={playback} update={update} />
        <div className="controls">
          {settings('Shuffle', <Shuffle />, p.shuffle, () => update(toggleShuffle), !!online)}
          <button aria-label="Previous" data-tip={online ? 'Previous saved stream' : 'Previous'} disabled={online ? !playback.stationStep : !track} onClick={() => playback.step(-1)}><SkipBack fill="currentColor" /></button>
          <button className="play" aria-label={playing ? 'Pause' : 'Play'} data-tip={playing ? 'Pause' : 'Play'}
            onClick={() => track || list.tracks.length || p.requests.length ? void playback.playPause() : setModal('music')}>
            {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <button aria-label="Next" data-tip={online ? 'Next saved stream' : 'Next'} disabled={online ? !playback.stationStep : !list.tracks.length && !p.requests.length && !p.remaining.length}
            onClick={() => playback.step(1)}><SkipForward fill="currentColor" /></button>
          {settings('Repeat: ' + p.repeat, p.repeat === 'One' ? <Repeat1 /> : <Repeat />, p.repeat !== 'Off',
            () => update({ repeat: p.repeat === 'Off' ? 'All' : p.repeat === 'All' ? 'One' : 'Off' }), !!online)}
        </div>
        <div className="tools">
          <div className="volume">
            <button data-tip={p.muted ? 'Unmute' : 'Mute'} aria-label={p.muted ? 'Unmute' : 'Mute'} onClick={() => update({ muted: !p.muted })}>
              {p.muted ? <VolumeX /> : <Volume2 />}
            </button>
            <input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={p.muted ? 0 : p.volume}
              style={{ '--fill': (p.muted ? 0 : p.volume * 100) + '%' } as CSSProperties}
              aria-valuetext={p.muted ? 'Muted' : Math.round(p.volume * 100) + '%'}
              onChange={event => update({ volume: event.target.valueAsNumber, muted: false })} />
            <span aria-hidden="true">{p.muted ? 0 : Math.round(p.volume * 100)}%</span>
          </div>
          <button className="speed" data-tip={online?.live ? 'Sleep timer' : 'Playback settings'} aria-label="Playback settings" onClick={() => setModal('playback')}>
            {timer ? <><Clock />{formatTime(timer)}</> : online?.live ? <Clock /> : playback.region?.end ? 'A–B' : p.rate + '×'}
          </button>
          <button aria-label="Listening room" data-tip="Listening room · V" className="room-launch"
            disabled={!track} onClick={() => setRoom(true)}><Disc3 /></button>
          {settings('Equalizer', <SlidersHorizontal />, p.showEq && !p.compact,
            () => update({ showEq: p.compact || !p.showEq, compact: false }))}
          {settings('Playlist', <ListMusic />, p.showQueue && !p.compact,
            () => update({ showQueue: p.compact || !p.showQueue, compact: false }))}
        </div>
      </section>
      {busy && modal !== 'sources' && scanMeter}
      {playback.loading && <LoadMeter delayed key={playback.loading.item} task={playback.loading}>
        {playback.slow && <button className="outline" onClick={() => void playback.retry()}><RefreshCw />Retry</button>}
      </LoadMeter>}
      {online && (online.problem || (online.direct && online.status === 'playing') || online.status === 'waiting') && <div className="online-message" role="status">
        <span>{online.problem || (online.status === 'waiting' ? 'Waiting for the stream…' : 'Direct playback · Effects and live meters are unavailable.')}</span>
        {(online.problem || online.status === 'waiting') && <button className="outline" onClick={() => playback.retry()}>Retry</button>}
        {online.problem && <a target="_blank" rel="noreferrer" href={online.item.url === rainwave.url ? rainwavePage : online.item.url}>
          {online.item.url === rainwave.url ? 'Open Rainwave' : 'Open link'}
        </a>}
      </div>}
      {p.showEq && !p.compact && !online?.direct && <Equalizer profile={p} analyzer={playing && motion && !room ? engine.current?.analyzer : undefined} update={update} openSpace={() => setModal('space')} />}
    </div>
    {(notice || error) && !busy && !playback.loading && <div className="notice" role="status">
      {error ? <><span>{error}</span><button className="outline" onClick={() => setModal('profiles')}>Profiles</button></> : notice}
      {!error && <button aria-label="Dismiss" onClick={() => setNotice('')}><X /></button>}
    </div>}
    {p.showQueue && !p.compact && <Playlist profile={p} update={update} index={index} available={available}
      playing={playing && !online} cover={cover} online={!!online} play={playback.play} busy={busy} subfolders={subfolders}
      connect={connect ? () => setModal('music') : undefined}
      open={target => setModal(target)}
      addTracks={ids => { setPending(ids); setModal('add') }}
      aboutTrack={item => { setDetails(item); setModal('track') }} />}
    <footer>
      {p.tracks.length > 0 && <button className="browse-button" aria-label="Browse music" data-tip="Browse music · B"
        onClick={() => setModal('browse')}><LibraryBig />Browse</button>}
      <button className="radio-launch" aria-label="Radio and streams" aria-pressed={!!online}
        data-tip="Radio and streams · R" aria-keyshortcuts="R" onClick={() => setModal('online')}><Radio />Radio</button>
      <button aria-label="Music sources" data-tip="Music sources" onClick={() => setModal('sources')}>
        <FolderOpen /><span className="source-text">Music sources</span>
        {localName && !busy && <span className="connected"><i />{mountedNames.current.size > 1 ? mountedNames.current.size + ' folders' : localName}</span>}
      </button>

      <button className="cache-link" data-tip="Playback cache" aria-label="Playback cache" onClick={() => setModal('cache')}>
        <HardDrive />{p.cacheMiB ? (cache.bytes / 1048576).toFixed(1) + ' / ' + p.cacheMiB + ' MiB' : 'Cache off'}
      </button>
    </footer>
    <div className="credits">
      <span>v{version}</span>
      <a href="https://dmoliveira.github.io/my-cv-public/cv/human/" target="_blank" rel="noreferrer">by DMZ</a>
      <a href={release} target="_blank" rel="noreferrer">GitHub</a>
    </div>
    {modal && <Dialog title={titles[modal]} close={() => setModal(undefined)}>
      {modal === 'music' && <AddMusic profile={p} folders={mounted} busy={busy} error={launcherError} subfolders={subfolders}
        useFolder={name => { setModal(undefined); void openLocalLibrary('add', name) }}
        explore={name => { setPreviewFolder(name); setModal('preview') }}
        drive={() => openDrive()} chooseFolder={() => { setModal(undefined); addDirectory() }}
        chooseFiles={() => fileInput.current?.click()} build={() => setModal('builder')} online={() => setModal('online')} />}
      {modal === 'drive' && <DrivePanel profile={p} session={drive} reconnect={driveTarget} subfolders={subfolders}
        back={() => setModal(driveTarget ? 'sources' : 'music')} desktop={() => { setModal(undefined); addDirectory() }}
        connect={setDrive} disconnect={() => disconnectDrive()} save={saveBuiltList} refresh={refreshDrive} />}
      {modal === 'preview' && <MountedPreview profile={p} folder={previewFolder} back={() => setModal('music')} save={saveBuiltList} />}
      {modal === 'builder' && <PlaylistBuilder profile={p} back={() => setModal('music')} save={saveBuiltList} />}
      {modal === 'online' && <OnlinePanel profile={p} update={update} active={online} draft={onlineDraft}
        play={station => { playback.tune(station); setModal(undefined) }}
        stop={() => { playback.leaveOnline(); setModal(undefined) }} />}
      {modal === 'jump' && <Jump profile={p} index={index} cover={cover} available={available} choose={(id, next) => {
        setModal(undefined)
        if (next) {
          update(prev => enqueue(prev, id, true))
          setNotice('Queued “' + index.get(id)?.title + '” next for local playback.')
        } else void playback.jump(id)
      }} />}
      {modal === 'browse' && <BrowseMusic profile={p} index={index} available={available}
        play={(ids, title, id) => {
          setModal(undefined)
          void playback.play(id, 'library', undefined, ids, title)
        }}
        queue={ids => {
          update(prev => enqueue(prev, ids, true))
          setNotice('Queued ' + ids.length + (ids.length === 1 ? ' track' : ' tracks') + ' to play next.')
          setModal(undefined)
        }}
        save={ids => { setPending(ids); setModal('add') }}
        reconnect={() => setModal('sources')} />}
      {modal === 'profiles' && <>
        <p>Each profile has its own playlists and settings in this browser.</p>
        {profiles.map(item => <button key={item.id} className="choice" aria-pressed={p.id === item.id}
          onClick={() => {
            if (item.id !== p.id) {
              playback.rememberPosition()
              select(item.id)
            }
            setModal(undefined)
          }}><UserRound />{item.name}</button>)}
      </>}
      {modal === 'organize' && <>
        {!!p.tracks.length && <button className="choice" onClick={() => setModal('builder')}><ListMusic />Build from library</button>}
        <h3>Manage playlists</h3>
        {p.lists.map(item => <button className="choice" key={item.id} aria-pressed={item.id === p.list}
          onClick={() => update({ list: item.id })}>{item.id === p.list ? '✓ ' : ''}{item.name}<span>{item.tracks.length} tracks</span></button>)}
        <button className="choice" onClick={() => setModal('playlist')}>+ New playlist</button>
        <h3>{list.name}</h3>
        <button className="choice" onClick={() => setModal('rename')}><Pencil />Rename playlist</button>
        <button className="choice" onClick={() => setModal('duplicate')}><Copy />Duplicate playlist</button>
        <div className="timer-options file-options">
          <button className="outline" onClick={() => playlistInput.current?.click()}><Upload />Import M3U</button>
          <button className="outline" disabled={!list.tracks.length} onClick={downloadPlaylist}><Download />Export M3U8</button>
        </div>
        <h3>Sort playlist</h3>
        <div className="timer-options">
          {(['title', 'artist', 'path'] as const).map(field => <button className="outline" key={field}
            disabled={list.tracks.length < 2} onClick={() => sortList(field)}>
            <ArrowDownAZ />{field === 'title' ? 'Title' : field === 'artist' ? 'Artist' : 'File path'}
          </button>)}
        </div>
        <button className="choice danger" disabled={p.lists.length <= 1} onClick={() => setModal('delete')}>
          <Trash2 />Delete playlist
        </button>
        {p.lists.length <= 1 && <p>Keep at least one playlist in this profile.</p>}
      </>}
      {modal === 'import' && imported && <>
        <h3>{imported.ids.length} {imported.ids.length === 1 ? 'track' : 'tracks'} matched</h3>
        <p>{imported.ids.length ? 'Create a new playlist in the original order.' : 'Add the music folder to your library first, then import the playlist again.'}</p>
        <dl>
          <dt>Missing or unsupported</dt><dd>{imported.missing}</dd>
          <dt>Ambiguous filenames</dt><dd>{imported.ambiguous}</dd>
          <dt>Duplicates skipped</dt><dd>{imported.duplicates}</dd>
        </dl>
        <p>Only existing library tracks are used. External links are skipped.</p>
        {imported.radio && <button className="outline" onClick={() => {
          setOnlineDraft(imported.radio)
          setModal('online')
        }}><Radio />Review online links separately</button>}
        {!!imported.ids.length && <form noValidate onSubmit={addName}>
          <input name="name" aria-label="Playlist name" autoFocus maxLength={40} defaultValue={imported.name} />
          <button className="accent">Import</button>
        </form>}
      </>}
      {modal === 'delete' && <>
        <p>Remove “{list.name}” from this profile? All {list.tracks.length} tracks will stay in your library and on disk.</p>
        <div className="timer-options">
          <button className="outline" onClick={() => setModal(undefined)}>Cancel</button>
          <button className="outline danger" onClick={() => { update(deletePlaylist); setModal(undefined) }}>Delete playlist</button>
        </div>
      </>}
      {modal === 'add' && <>
        <h3>{pending.length === 1 ? index.get(pending[0])?.title : pending.length + ' selected tracks'}</h3>
        {p.lists.map(item => {
          const existing = new Set(item.tracks)
          const count = pending.filter(id => !existing.has(id)).length
          return <button key={item.id} className="choice" aria-label={item.name} disabled={!count}
            onClick={() => {
              update(prev => addToPlaylist(prev, item.id, pending))
              setNotice('Added ' + count + (count === 1 ? ' track to ' : ' tracks to ') + item.name + '.')
              setModal(undefined)
            }}>
            <ListMusic />{item.name}<span>{count ? '+' + count : 'Added'}</span>
          </button>
        })}
      </>}
      {(modal === 'profiles' || modal === 'playlist' || modal === 'rename' || modal === 'duplicate' || modal === 'add') && <form noValidate onSubmit={addName} style={{flexWrap: 'wrap'}}>
        {modal === 'playlist' && !!list.tracks.length && <label className="folder-setting" style={{width: '100%'}}>
          <input name="populate" type="checkbox" />Start with {list.tracks.length} tracks from {list.name}
        </label>}
        <input name="name" autoFocus defaultValue={modal === 'rename' ? list.name : modal === 'duplicate' ? list.name.slice(0, 33) + ' copy' : ''} required maxLength={40} placeholder={modal === 'profiles' ? 'New profile name' : 'Playlist name'} aria-label="Name" />
        <button className="accent">{modal === 'rename' ? 'Save' : modal === 'add' ? 'Create and add' : 'Create'}</button>
      </form>}
      {modal === 'profiles' && <ProfileBackup profile={p} profiles={profiles} position={playback.localPosition}
        restore={(name, copy) => {
          create(name, copy)
          setModal(undefined)
          setNotice('Added “' + name + '” to Profiles. Switch to it and reconnect your music when ready.')
        }} />}
      {modal === 'space' && <>
        <SpacePanel profile={p} update={update} />
        <button className="outline" onClick={() => setModal(undefined)}>Done</button>
      </>}
      {modal === 'skins' && <>
        <SkinGallery profile={p} update={update} />
        <button className="outline" onClick={() => setModal(undefined)}>Done</button>
      </>}
      {modal === 'playback' && <>
        {!online?.live && <div className="cache-setting">Playback speed
          <Picker label="Playback speed" value={String(p.rate)} change={value => update({ rate: Number(value) })}
            items={speeds.map(rate => ({ value: String(rate), label: rate + '×' }))} />
        </div>}
        {!online && track && duration > 0 && <LoopControls playback={playback} skin={p.skin} />}
        <h3>Sleep timer</h3>
        <p>{timer ? 'Pausing in ' + formatTime(timer) : 'Pause playback after a set time.'}</p>
        <div className="timer-options">
          {[15, 30, 45, 60].map(minutes => <button className="outline" key={minutes}
            onClick={() => playback.setTimer(minutes)}>{minutes} min</button>)}
          {timer > 0 && <button onClick={() => playback.setTimer(0)}>Cancel timer</button>}
        </div>
      </>}
      {modal === 'track' && details && <>
        <div className="details">
          <Jacket path={p.illustrated ? details.path : undefined} cover={details.id === track?.id ? cover : undefined} />
          <div><h3>{details.title}</h3>
            {details.artist && <p>{details.artist}</p>}
            {details.album && <p>{details.album}</p>}
          </div>
        </div>
        <dl>
          <dt>Source</dt><dd>{details.source}</dd>
          <dt>File</dt><dd>{details.path}</dd>
          <dt>Duration</dt><dd>{formatTime(details.duration)}</dd>
        </dl>
        {!available.has(details.id) && <button className="choice" onClick={() => unavailable(details)}>
          <RefreshCw />Reconnect source
        </button>}
      </>}
      {modal === 'cache' && <CachePanel profile={p} update={update} playback={playback} />}
      {modal === 'sources' && <>
        {isLauncher ? <>
          <button className="choice" disabled={busy} onClick={() => setModal('music')}>
            <FolderOpen />{localName ? 'Explore mounted folders' : 'Connect mounted folder'}<span>{mounted.length}</span>
          </button>
          {launcherError && <p role="alert">Reopen SignalCrate.command to reach your mounted folders.</p>}
        </> : <>
          <p>Choose a mounted folder or drag it from Finder or File Explorer onto the player.</p>
          {folderPicker && <button className="choice" disabled={busy} onClick={() => void importFolder()}>
            <FolderOpen />Open read-only folder
          </button>}
          <button className="choice" disabled={busy} onClick={() => pickDirectory()}>
            <FolderOpen />Use browser folder picker
          </button>
          <p className="picker-hint">If Chrome says “Upload”, it’s asking for local access. The player reads your files on this device.</p>
        </>}
        <button className="choice" disabled={busy} onClick={() => openDrive()}><Cloud />Google Drive
          <span>{drive ? 'Connected' : 'Browse folders'}</span>
        </button>
        {drive && <button className="choice" onClick={() => disconnectDrive()}>Disconnect Google Drive</button>}
        <button className="choice" onClick={() => setModal('online')}><Radio />Open stream or website</button>
        {subfolders}
        <SourceStatus profile={p} update={update} available={available} scans={scans} busy={busy}
          mounted={mounted} saved={saved} refresh={name => void importFolder(name)}
          preview={name => { setPreviewFolder(name); setModal('preview') }} />
        {isLauncher && <button className="choice" disabled={busy} onClick={addDirectory}>
          <FolderOpen />Add network or local folder
        </button>}
        <button className="choice" disabled={busy} onClick={() => fileInput.current?.click()}><Music />Choose individual files</button>
        {isLauncher && localName && <button className="stop-launcher" disabled={busy} onClick={() => void disconnect()}>
          Stop local launcher
        </button>}
        {!isLauncher && <div className="launcher-card">
          <h3><HardDrive />Mac launcher</h3>
          <p>If the browser blocks your share, start SignalCrate.command with the mounted folder.</p>
          <div className="launcher-actions">
            <a className="local-option" href={launcherOrigin + '/'} target="_blank" rel="noreferrer">Open local player</a>
            <a href={release + '/releases/latest/download/SignalCrate-Mac.zip'}>Download for Mac</a>
          </div>
        </div>}
        {busy ? scanMeter : notice && <p role="status">{notice}</p>}
      </>}
      {modal === 'help' && <>
        <p>Choose Add folder or files → Explore to preview a mounted folder before adding anything. Browse subfolders or select a repeated filename such as “master”. Build from library works with tracks already added.</p>
        <p>Choose Google Drive in Add music. Open a mounted folder with Drive for desktop or connect in your browser. Choose Explore this folder to preview music.</p>
        <p>Choose audio files or a mounted folder. Filter by folder to play its tracks in order. Drag rows to reorder the full playlist.</p>
        <p>If the browser blocks a mounted folder, use the Mac launcher in Music sources. It opens a local copy of the player with the folder connected.</p>
        <p>Press R and choose Play on OC ReMix Radio for Rainwave’s live broadcast. You can also drop a link onto the player to review it. Preview station lists from M3U and PLS files or links. Pause disconnects a live station. Use the stop icon beside the clock to return to your local track.</p>
        <p>Press J to jump to any track. Use the arrow keys, then Enter to play or Shift+Enter to queue it next. Click the duration to switch to time remaining.</p>
        <p>Press B to browse folders and playlists. Fresh picks draws up to 25 connected tracks outside your recent history. Open a collection to play, queue or save any filtered selection.</p>
        <p>Open Listening room with the record button or V. Choose Aurora for a landscape or Cascade for a rolling spectrum. Lower frequencies are on the left, and the newest reading is at the front. Press H to hide the controls and click anywhere to bring them back. Press Escape to return.</p>
        <p>Drop an M3U or M3U8 file to match tracks already in the library. The playlist menu also lets you export an M3U8 file.</p>
        <p>Start a search match to play through those results. Clear the search to keep browsing. Choose Up next → Exit search mix to return to the full source.</p>
        <p>Pop out player opens a small window with the same stream. Keep this tab open. Use the chevron to show the spectrum and next track.</p>
        <p>Search handles typos and missing accents. Press Enter to play the best match. Select tracks lets you add a whole search or a Shift-click range to a playlist. Library shows all imported tracks.</p>
        <p>Choose Rock, Calm or another Sound filter and adjust strength while you listen. The floppy disk saves the ten EQ bands and preamp separately. Choose Off to bypass the filter.</p>
        <p>Open Space by the sound filter to add a room effect. Adjust the mix and use the switch to compare with the original. Reset EQ and sound clears both effects.</p>
        <p>Click the meter to cycle visuals. In Skins, combine any color with a material. Turn on Button sounds for subtle clicks that follow the material, volume and mute setting.</p>
        <p>Space plays or pauses. Use ← and → to seek five seconds. N and P skip tracks, F saves a favorite, M mutes, and / searches. Use Alt + ↑ or ↓ on a playlist row to move it.</p>
        <p>In Up next, drag tracks or use Alt + ↑ or ↓ to change the order. Save keeps the upcoming tracks in a playlist. Undo reverses the most recent queue edit until the queue changes again.</p>
        <p>Use the track menu to play a song next, add it to the end of the queue, or add it to another playlist. The speed button opens the sleep timer and A–B loop controls.</p>
        <p>Press [ to mark the start and ] to loop back. Press \ or seek outside the loop to clear it. Markers reset when the track changes.</p>
        <p>Back up a profile to move playlists and settings between browsers or to the Mac launcher. Restore creates a copy. Use Music sources to reconnect a folder or select files again. Click the memory counter to adjust the playback cache, see buffered time or release earlier tracks. Drag the waveform to preview a position, then release to seek.</p>
      </>}
    </Dialog>}
  </div>
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    ref.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true })
  }, [title])
  return <dialog ref={ref} aria-label={title} onCancel={event => {
    // Cancelling a file picker must leave the containing dialog open.
    if (event.target === event.currentTarget) close()
  }} onClick={event => {
    if (event.target === event.currentTarget) {
      const box = event.currentTarget.getBoundingClientRect()
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close()
    }
  }}>
    <div className="panel-title"><h2>{title}</h2><button aria-label="Close" onClick={close}><X /></button></div>
    {children}
  </dialog>
}
const root = createRoot(document.getElementById('root')!)
void readLibrary().then(initial => root.render(<App initial={initial} />))
