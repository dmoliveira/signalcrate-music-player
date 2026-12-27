import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronDown, CircleHelp, FolderOpen, HardDrive, ListMusic, Music, Palette, Pause, Play,
  Plus, RefreshCw, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward,
  SlidersHorizontal, Trash2, UserRound, Volume2, VolumeX, Waves, X
} from 'lucide-react'
import { Player } from './audio'
import { usePointer } from './cursor'
import { registerStreams } from './stream'
import { Equalizer, Meter, Timeline } from './Display'
import { collect, describe, folderPicker, getFolder, saveFolder, scan, scanDropped, type Folder } from './files'
import { cacheSizes, restoreProfile, formatTime, mergeTracks, moveTrack, newProfile, skins, type Profile, type Track } from './model'
import { version } from '../package.json'
import './style.css'
import './motion.css'

const local = location.hostname === '127.0.0.1' && location.hash.match(/^#local=([a-f0-9-]{36})$/)
const libraryUrl = local ? '/local/' + local[1] + '/library' : undefined
const release = 'https://github.com/dmoliveira/signalcrate-music-player'
if (!local) registerStreams()

const storageKey = 'signalcrate-music-player:profiles:v1'
type Library = { active: string; profiles: Profile[] }
function readLibrary(): Library {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (data?.profiles?.some((profile: Profile) => profile.id === data.active)) {
      return { active: data.active, profiles: data.profiles.map(restoreProfile) }
    }
  } catch {
    // Storage may be unavailable in private browsing.
  }
  const profile = newProfile('Personal')
  return { active: profile.id, profiles: [profile] }
}
function App() {
  const [library, setLibrary] = useState(readLibrary)
  const [error, setError] = useState('')
  const active = library.profiles.find(profile => profile.id === library.active)!
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(library))
      setError('')
    } catch {
      setError('Browser storage is unavailable. Changes will last only for this session.')
    }
  }, [library])
  function update(changes: Partial<Profile> | ((profile: Profile) => Profile)) {
    setLibrary(prev => ({
      ...prev, profiles: prev.profiles.map(profile => {
        if (profile.id !== active.id) return profile
        return typeof changes === 'function' ? changes(profile) : { ...profile, ...changes }
      })
    }))
  }
  function create(name: string) {
    const profile = newProfile(name)
    setLibrary(prev => ({ active: profile.id, profiles: [...prev.profiles, profile] }))
  }
  const cursors = usePointer(active.skin, active.themedCursor)
  return <main style={cursors} data-skin={active.skin} data-motion={active.animations} data-cursor={active.themedCursor}>
    <Deck key={active.id} profile={active} update={update} profiles={library.profiles}
      select={id => setLibrary(prev => ({ ...prev, active: id }))} create={create} error={error} />
  </main>
}

type Props = {
  profile: Profile
  update: (changes: Partial<Profile> | ((profile: Profile) => Profile)) => void
  profiles: Profile[]
  select: (id: string) => void
  create: (name: string) => void
  error: string
}
function Deck({ profile: p, update, profiles, select, create, error }: Props) {
  const [modal, setModal] = useState<'profiles' | 'skins' | 'sources' | 'help' | 'playlist' | 'cache'>()
  const [notice, setNotice] = useState('')
  const [cache, setCache] = useState({ bytes: 0, streaming: false })
  const [buffering, setBuffering] = useState(false)
  const [localName, setLocalName] = useState('')
  const [busy, setBusy] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(p.position)
  const [peaks, setPeaks] = useState<number[]>([])
  const [search, setSearch] = useState('')
  const [available, setAvailable] = useState(new Set<string>())
  const [saved, setSaved] = useState(new Set<string>())
  const player = useRef<Player>(null)
  const files = useRef(new Map<string, File | FileSystemFileHandle | string>())
  const folders = useRef(new Map<string, Folder>())
  const fileInput = useRef<HTMLInputElement>(null)
  const directoryInput = useRef<HTMLInputElement>(null)
  const dragIndex = useRef(-1)
  const intent = useRef(0)
  const current = useRef<string>(undefined)
  const [history, setHistory] = useState<string[]>([])
  const list = p.lists.find(item => item.id === p.list)!
  const indexed = new Map(p.tracks.map(track => [track.id, track]))
  const tracks = list.tracks.map(id => indexed.get(id)!).filter(Boolean)
  const track = p.current ? indexed.get(p.current) : undefined
  const visible = tracks.filter(item => (item.title + ' ' + item.source).toLowerCase().includes(search.trim().toLowerCase()))
  const duration = track?.duration || 0

  useEffect(() => {
    let mounted = true
    if (libraryUrl) void openLocalLibrary()
    for (const name of p.folders) {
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
      intent.current++
      player.current?.dispose()
    }
  }, [p.id])
  useEffect(() => { player.current?.apply(p) }, [p])
  function bindAudio(audio: HTMLAudioElement) {
    audio.onended = () => step(1, true)
    audio.onplay = () => setPlaying(true)
    audio.onwaiting = () => setBuffering(!audio.paused)
    audio.onplaying = () => setBuffering(false)
    audio.onpause = () => {
      setPlaying(false)
      setBuffering(false)
      if (current.current && audio.src) update({ position: audio.currentTime })
    }
    audio.ontimeupdate = () => {
      setPosition(audio.currentTime)
      if (!audio.paused && player.current) setPeaks(player.current.sample())
      if (Math.abs(audio.currentTime - p.position) >= 4) update({ position: audio.currentTime })
    }
    audio.onloadedmetadata = () => {
      const id = current.current
      if (id && Number.isFinite(audio.duration)) update(prev => ({
        ...prev, tracks: prev.tracks.map(item => item.id === id ? { ...item, duration: audio.duration } : item)
      }))
    }
    audio.onerror = () => {
      if (!audio.error || !audio.src) return
      setBuffering(false)
      const engine = player.current
      if (engine?.stream.streaming) {
        void engine.retryDirect(position).catch(() => setNotice('Press Play to retry or reconnect the folder.'))
      } else setNotice('Unable to play this track. Check the file format or reconnect its source.')
    }
  }
  useEffect(() => {
    if (player.current) bindAudio(player.current.audio)
  })
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (modal || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof HTMLElement && event.target.closest('input,select,button'))) return
      if (event.code === 'Space') {
        event.preventDefault()
        void playPause()
      }
      if (event.key === 'ArrowRight') seek(position + 5)
      if (event.key === 'ArrowLeft') seek(position - 5)
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })
  function startEngine() {
    if (!player.current) {
      player.current = new Player((bytes, streaming) => setCache({ bytes, streaming }))
      bindAudio(player.current.audio)
    }
    player.current.apply(p)
    return player.current
  }
  async function play(item: Track, at = 0, remember = true) {
    const file = files.current.get(item.id)
    if (!file) {
      setNotice('Reconnect ' + item.source + ' to play this track.')
      setModal('sources')
      return
    }
    const ticket = ++intent.current
    try {
      const engine = startEngine()
      // Keep play() in the click handler for browsers with strict media activation rules.
      void engine.context.resume()
      const data = typeof file === 'string' || file instanceof File ? file : await file.getFile()
      if (ticket !== intent.current) return
      if (remember && track && track.id !== item.id) setHistory(prev => [...prev.slice(-99), track.id])
      current.current = item.id
      setPosition(at)
      setPeaks([])
      setNotice('')
      update({ current: item.id, position: at })
      await engine.load(data, item.id, at)
    } catch (err) {
      if (ticket !== intent.current || (err instanceof DOMException && err.name === 'AbortError')) return
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setNotice('Press Play to start audio in this browser.')
      } else {
        setNotice('Could not play ' + item.title + '. Check the file or reconnect its folder.')
      }
    }
  }
  async function playPause() {
    const audio = player.current?.audio
    if (audio?.src && current.current === p.current) {
      if (!audio.paused) audio.pause()
      else {
        try {
          void player.current!.context.resume()
          await audio.play()
        } catch { setNotice('Check the file or reconnect its source.') }
      }
    } else if (track) await play(track, position)
    else if (tracks.length) await play(tracks[0])
    else fileInput.current?.click()
  }
  function seek(value: number) {
    const time = Math.min(duration, Math.max(0, value))
    if (player.current?.audio.src) player.current.audio.currentTime = time
    setPosition(time)
    update({ position: time })
  }
  function stop() {
    intent.current++
    current.current = undefined
    player.current?.stop()
    setPosition(0)
    setPeaks([])
    setPlaying(false)
    update({ current: undefined, position: 0 })
  }
  function step(direction: number, ended = false) {
    if (!tracks.length) return
    if (ended && p.repeat === 'One' && track) {
      seek(0)
      void playPause()
      return
    }
    const index = list.tracks.indexOf(p.current || '')
    if (direction < 0 && history.length) {
      const previous = indexed.get(history[history.length - 1])
      setHistory(history.slice(0, -1))
      if (previous) {
        void play(previous, 0, false)
        return
      }
    }
    let next = index + direction
    if (p.shuffle && direction > 0) {
      const choices = tracks.filter(item => item.id !== p.current && !history.includes(item.id))
      if (choices.length) next = tracks.indexOf(choices[Math.floor(Math.random() * choices.length)])
      else if (p.repeat === 'All') {
        setHistory([])
        next = 0
      } else next = tracks.length
    }
    if (next >= tracks.length || next < 0) {
      if (p.repeat === 'All') next = next < 0 ? tracks.length - 1 : 0
      else {
        if (ended) seek(0)
        return
      }
    }
    void play(tracks[next])
  }
  function addFiles(input: File[]) {
    if (!input.length) return
    const folder = input[0].webkitRelativePath?.split('/')[0] || undefined
    const entries = collect(input, folder, p.includeSubfolders)
    if (!entries.length) {
      setNotice(folder && !p.includeSubfolders ? 'No audio in this folder. Enable Include subfolders and try again.' : 'No supported audio files found.')
      return
    }
    for (const { file, track } of entries) files.current.set(track.id, file)
    setAvailable(new Set(files.current.keys()))
    update(prev => mergeTracks(prev, entries.map(item => item.track), folder, p.includeSubfolders))
    setNotice('')
    setModal(undefined)
    if (!p.current && !list.tracks.length) void play(entries[0].track)
  }
  function addFolder(name: string, result: { tracks: Track[]; handles: Map<string, File | FileSystemFileHandle | string> }) {
    if (!result.tracks.length) {
      setNotice(p.includeSubfolders
        ? 'No supported audio files found. Your playlist is unchanged.'
        : 'No audio in this folder. Enable Include subfolders and try again.')
      return false
    }
    for (const [id, file] of result.handles) files.current.set(id, file)
    setAvailable(new Set(files.current.keys()))
    update(prev => mergeTracks(prev, result.tracks, name, p.includeSubfolders))
    setModal(undefined)
    setNotice('')
    return true
  }
  async function openLocalLibrary() {
    if (!libraryUrl) return
    setBusy(true)
    try {
      const response = await fetch(libraryUrl + '?recursive=' + p.includeSubfolders)
      if (!response.ok) throw new Error('Folder unavailable')
      const { folder, items } = await response.json() as { folder: string; items: { name: string; url: string }[] }
      const handles = new Map<string, string>()
      const tracks = items.map(item => {
        const track = describe(folder + '/' + item.name, folder)
        handles.set(track.id, item.url)
        return track
      }).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }))
      if (addFolder(folder, { tracks, handles })) setLocalName(folder)
    } catch {
      setNotice('The local player cannot reach the folder. Check the mounted share and reopen SignalCrate.command.')
    } finally { setBusy(false) }
  }
  async function dropMusic(data: DataTransfer) {
    if (busy) return
    const input = Array.from(data.files)
    // Capture entries during the drop event, before the browser revokes access.
    const entries = Array.from(data.items, item => item.webkitGetAsEntry?.())
    const dirs = entries.filter((item): item is FileSystemDirectoryEntry => !!item?.isDirectory)
    if (!dirs.length) {
      if (input.length) addFiles(input)
      return
    }
    setBusy(true)
    try {
      for (const dir of dirs) {
        const result = await scanDropped(dir, p.includeSubfolders)
        addFolder(dir.name, result)
      }
      const songs = input.filter((_, index) => entries[index]?.isFile)
      if (songs.length) addFiles(songs)
    } catch {
      setNotice('This folder could not be read. Check the share or try the browser folder picker.')
    } finally { setBusy(false) }
  }
  async function importFolder(name?: string) {
    if (libraryUrl && name === localName) return openLocalLibrary()
    if (!folderPicker || (name && !folders.current.has(name))) {
      directoryInput.current?.click()
      return
    }
    setBusy(true)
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
      const result = await scan(handle, p.includeSubfolders)
      if (!addFolder(handle.name, result)) return
      folders.current.set(handle.name, handle)
      try {
        await saveFolder(p.id, handle)
        setSaved(prev => new Set(prev).add(handle.name))
      } catch {
        setNotice('Folder access lasts for this session. Choose the folder again after reloading.')
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setNotice('Folder unavailable. Check the connection, drag it from Finder, or try the browser folder picker.')
      }
    } finally { setBusy(false) }
  }
  function changeList(id: string) {
    stop()
    setSearch('')
    setHistory([])
    update({ list: id })
  }
  function editList(ids: string[]) {
    update({ lists: p.lists.map(item => item.id === p.list ? { ...item, tracks: ids } : item) })
  }
  function remove(id: string) {
    if (p.current === id) stop()
    editList(list.tracks.filter(key => key !== id))
    setHistory(prev => prev.filter(key => key !== id))
  }
  function newList(name: string) {
    const id = crypto.randomUUID()
    changeList(id)
    update({ lists: [...p.lists, { id, name, tracks: [] }], showQueue: true })
  }
  function addName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    if (!name) return
    if (modal === 'profiles') create(name)
    else newList(name)
    setModal(undefined)
  }
  const inputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(event.target.files || []))
    event.target.value = ''
  }
  const subfolders = <label className="folder-setting">
    <input type="checkbox" checked={p.includeSubfolders} disabled={busy}
      onChange={event => update({ includeSubfolders: event.target.checked })} />
    Include subfolders
  </label>
  const settings = (title: string, icon: ReactNode, pressed: boolean, action: () => void) =>
    <button aria-label={title} title={title} aria-pressed={pressed} onClick={action}>{icon}</button>
  return <div className="deck" onDragOver={event => event.preventDefault()} onDrop={event => {
    event.preventDefault()
    if (event.dataTransfer.files.length || event.dataTransfer.items.length) void dropMusic(event.dataTransfer)
  }}>
    <input hidden ref={fileInput} type="file" multiple accept="audio/*,.mp3,.flac,.m4a,.wav,.ogg,.opus" onChange={inputChange} />
    <input hidden ref={directoryInput} type="file" multiple {...{ webkitdirectory: '' }} onChange={inputChange} />
    <header className={playing ? 'on-air' : ''}>
      <h1 className="brand">
        <span className="brand-art">
          <img src="./banner.webp" alt="SignalCrate" />
          <span aria-hidden="true" className="logo-bars">
            <i /><i /><i /><i /><i />
          </span>
        </span>
      </h1>
      <button className="profile" onClick={() => setModal('profiles')}><UserRound /><span>{p.name}</span><ChevronDown /></button>
      <button title="Help" aria-label="Help" onClick={() => setModal('help')}><CircleHelp /></button>
    </header>
    <section className={'panel player' + (playing ? ' on-air' : '')} aria-label="Player">
      <div className={'screen' + (p.ribbon ? ' ribbon' : '')}>
        <button className="visual" aria-label="Switch visualizer" title="Switch visualizer" onClick={() => update({ ribbon: !p.ribbon })}>
          <span aria-hidden="true" className={'tape ' + (!track ? 'idle' : buffering ? 'buffering' : playing ? 'playing' : 'paused')}
            style={{ backgroundImage: 'url(./tape-states.webp)' }}>
            <i className="reel left" /><i className="reel right" />
          </span>
          <Meter analyzer={playing ? player.current?.analyzer : undefined} ribbon={p.ribbon} motion={p.animations} skin={p.skin} />
        </button>
        <div className="track-info">
          <div className="track-top"><strong>{track?.title || 'Choose your music'}</strong>
            <time>{formatTime(position)} <span>/ {formatTime(track?.duration)}</span></time>
          </div>
          <span className="source">{buffering ? 'Buffering…' : track?.source || 'Local files and network folders'}</span>
          <Timeline peaks={peaks} position={position} duration={duration} seek={seek} />
        </div>
      </div>
      <div className="controls">
        <button aria-label="Previous" title="Previous" disabled={!tracks.length} onClick={() => step(-1)}><SkipBack fill="currentColor" /></button>
        <button className="play" aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'} onClick={() => void playPause()}>
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <button aria-label="Next" title="Next" disabled={!tracks.length} onClick={() => step(1)}><SkipForward fill="currentColor" /></button>
        <div className="volume">
          <button title={p.muted ? 'Unmute' : 'Mute'} aria-label={p.muted ? 'Unmute' : 'Mute'} onClick={() => update({ muted: !p.muted })}>
            {p.muted ? <VolumeX /> : <Volume2 />}
          </button>
          <input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={p.muted ? 0 : p.volume} onChange={event => update({ volume: event.target.valueAsNumber, muted: false })} />
        </div>
        {settings('Shuffle', <Shuffle />, p.shuffle, () => { setHistory([]); update({ shuffle: !p.shuffle }) })}
        {settings('Repeat: ' + p.repeat, p.repeat === 'One' ? <Repeat1 /> : <Repeat />, p.repeat !== 'Off',
          () => update({ repeat: p.repeat === 'Off' ? 'All' : p.repeat === 'All' ? 'One' : 'Off' }))}
        {settings('Equalizer', <SlidersHorizontal />, p.showEq, () => update({ showEq: !p.showEq }))}
        {settings('Playlist', <ListMusic />, p.showQueue, () => update({ showQueue: !p.showQueue }))}
        <button title="Skins" aria-label="Skins" onClick={() => setModal('skins')}><Palette /></button>
      </div>
    </section>
    {(notice || error || busy) && <div className="notice" role="status">{busy ? 'Reading folder…' : error || notice}
      {!busy && !error && <button aria-label="Dismiss" onClick={() => setNotice('')}><X /></button>}
    </div>}
    {p.showEq && <Equalizer profile={p} update={update} />}
    {p.showQueue && <section className="panel playlist" aria-label="Playlist">
      <div className="panel-title">
        <ListMusic size={18} />
        <select aria-label="Choose playlist" className="listname" value={p.list} onChange={event => changeList(event.target.value)}>
          {p.lists.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button aria-label="New playlist" title="New playlist" onClick={() => setModal('playlist')}><Plus /></button>
        <button aria-label="Sources" title="Add a folder or manage sources" onClick={() => setModal('sources')}><FolderOpen /></button>
        <button className="accent" onClick={() => fileInput.current?.click()}><Plus />Add files</button>
      </div>
      {tracks.length === 0 ? <div className="empty">
        <Music size={25} /><strong>Drop a folder or audio files here</strong>
        <span>Drag a mounted network folder from Finder or File Explorer.</span>
        <div className="folder-actions">
          <button className="outline" disabled={busy} onClick={() => setModal('sources')}><FolderOpen />Add folder</button>
          {subfolders}
        </div>
      </div> : <>
        <label className="search"><Search size={16} /><input placeholder="Find a track" aria-label="Find a track" value={search} onChange={event => setSearch(event.target.value)} />
          <span>{visible.length} {visible.length === 1 ? 'track' : 'tracks'}</span>
        </label>
        <ol>{visible.map(item => {
          const index = list.tracks.indexOf(item.id)
          return <li key={item.id} className={track?.id === item.id ? 'active' : ''} draggable={!search}
            onDragStart={() => { dragIndex.current = index }}
            onDragEnd={() => { dragIndex.current = -1 }}
            onDrop={event => {
              if (event.dataTransfer.files.length || search) return
              editList(moveTrack(list.tracks, dragIndex.current, index))
            }}>
            <button className="row" title={item.path} onClick={() => track?.id === item.id ? void playPause() : void play(item)}>
              <span className="index">{track?.id === item.id && playing ? <Waves /> : String(index + 1).padStart(2, '0')}</span>
              <strong>{item.title}</strong><span className="row-source">{available.has(item.id) ? item.source : 'Reconnect'}</span>
              <time>{formatTime(item.duration)}</time>
            </button>
            <button title="Remove from playlist" aria-label={'Remove ' + item.title} onClick={() => remove(item.id)}><Trash2 /></button>
          </li>
        })}</ol>
      </>}
    </section>}
    <footer><button onClick={() => setModal('sources')}><FolderOpen />Music sources</button>
      <button className="cache-link" title="Playback cache" aria-label="Playback cache" onClick={() => setModal('cache')}>
        <HardDrive />{p.cacheMiB ? (cache.bytes / 1048576).toFixed(1) + ' / ' + p.cacheMiB + ' MiB' : 'Cache off'}
      </button>
    </footer>
    <div className="credits">
      <span>v{version}</span>
      <a href="https://dmoliveira.github.io/my-cv-public/cv/human/" target="_blank" rel="noreferrer">by DMZ</a>
      <a href={release} target="_blank" rel="noreferrer">GitHub</a>
    </div>
    {modal && <Dialog title={{ profiles: 'Profiles', skins: 'Skins', sources: 'Music sources', help: 'Using SignalCrate', playlist: 'New playlist', cache: 'Playback cache' }[modal]} close={() => setModal(undefined)}>
      {modal === 'profiles' && <>
        <p>Each profile has its own playlists and settings in this browser.</p>
        {profiles.map(item => <button key={item.id} className="choice" aria-pressed={p.id === item.id}
          onClick={() => { select(item.id); setModal(undefined) }}><UserRound />{item.name}</button>)}
      </>}
      {(modal === 'profiles' || modal === 'playlist') && <form onSubmit={addName}>
        <input name="name" required maxLength={40} placeholder={modal === 'profiles' ? 'New profile name' : 'Playlist name'} aria-label="Name" />
        <button className="accent">Create</button>
      </form>}
      {modal === 'skins' && <>
        {skins.map(skin => <button className="choice" key={skin} aria-pressed={skin === p.skin} onClick={() => update({ skin, ribbon: skin === 'Ultraviolet' })}>
          <i className={'swatch ' + skin} />{skin}
        </button>)}
        <label className="cache-setting">Animations
          <input type="checkbox" checked={p.animations} onChange={event => update({ animations: event.target.checked })} />
        </label>
        <label className="cache-setting">Themed cursor
          <input type="checkbox" checked={p.themedCursor} onChange={event => update({ themedCursor: event.target.checked })} />
        </label>
        <button className="outline" onClick={() => setModal(undefined)}>Done</button>
      </>}
      {modal === 'cache' && <>
        <p>Recently read audio stays in memory for this tab. Your browser and operating system manage their own playback buffers.</p>
        {libraryUrl && <p>The local launcher streams directly from the mounted folder. Its streams use the browser’s playback buffer.</p>}
        <div className="cache-used"><strong>{(cache.bytes / 1048576).toFixed(2)} MiB</strong>
          <span>{cache.streaming ? 'In memory' : player.current?.audio.src ? 'Direct file playback' : 'No active stream'}</span>
        </div>
        <meter aria-label="Audio cache used" value={cache.bytes} max={Math.max(1, p.cacheMiB * 1048576)} />
        <label className="cache-setting">Maximum size
          <select aria-label="Maximum cache size" value={p.cacheMiB} onChange={event => update({ cacheMiB: Number(event.target.value) })}>
            {cacheSizes.map(size => <option key={size} value={size}>{size ? size + ' MiB' : 'Off'}</option>)}
          </select>
        </label>
        <label className="cache-setting">Clear when changing tracks
          <input type="checkbox" checked={p.clearOnChange} onChange={event => update({ clearOnChange: event.target.checked })} />
        </label>
        <button className="outline" onClick={() => player.current?.stream.clear()} disabled={!cache.bytes}><Trash2 />Clear cache</button>
        <p>Clearing the cache keeps your playlists and files. Closing the tab releases the cache.</p>
      </>}
      {modal === 'sources' && <>
        <p>Select the parent folder on your mounted SMB share. If Open is disabled, cancel the picker and drag the folder from Finder onto the player.</p>
        {libraryUrl ? <button className="choice" disabled={busy} onClick={() => void openLocalLibrary()}>
          <RefreshCw />Refresh local folder
        </button> : <a className="local-option" href={release + '/releases/latest/download/SignalCrate-Mac.zip'}>
          <HardDrive />Browser blocks the share? Download the Mac launcher
        </a>}
        {subfolders}
        <p>Applies to new imports and refreshes. Existing playlist entries stay in place.</p>
        {p.folders.filter(name => name !== localName).map(name => <button className="choice" disabled={busy} key={name} onClick={() => void importFolder(name)}>
          <RefreshCw />{name}<span>{saved.has(name) ? 'Refresh' : 'Reconnect'}</span>
        </button>)}
        {folderPicker && <button className="choice" disabled={busy} onClick={() => void importFolder()}><FolderOpen />Open read-only folder</button>}
        <button className="choice" disabled={busy} onClick={() => directoryInput.current?.click()}><FolderOpen />Use browser folder picker</button>
        <p>The browser may call this “Upload.” SignalCrate only reads the files locally.</p>
        <button className="choice" onClick={() => fileInput.current?.click()}><Music />Choose individual files</button>
        <p>File access may need to be renewed after a reload. Your music stays on your device or network.</p>
        {(notice || busy) && <p role="status">{busy ? 'Reading folder…' : notice}</p>}
      </>}
      {modal === 'help' && <>
        <p>Choose audio files or a mounted network folder. Click a track to play it. Drag rows to change the order.</p>
        <p>For a share that the browser blocks, use the Mac launcher in Music sources. It opens a local copy of the player with your selected folder connected.</p>
        <p>Click the spectrum to switch visuals. Use the palette to change skins and the sliders to shape the sound.</p>
        <p>Press Space to play or pause. Use ← and → to seek five seconds. Browser codec support varies.</p>
        <p>Profiles stay in this browser. Use Music sources to reconnect a folder or select files again. Click the memory counter to adjust the playback cache.</p>
      </>}
    </Dialog>}
  </div>
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={close}>
    <div className="panel-title"><h2>{title}</h2><button aria-label="Close" onClick={close}><X /></button></div>
    {children}
  </dialog>
}
createRoot(document.getElementById('root')!).render(<App />)
