import { useEffect, useMemo, useRef, useState } from 'react'
import { Player } from './audio'
import { Tuner, type Broadcast } from './Tuner'
import { nextStation, type Station } from './online'
import { playOnce } from './jump'
import { idleCache, type StreamFile } from './stream'
import { bufferedReading, readSize, type Reading } from './loading'
import { readTags } from './metadata'
import { nextTrack, previousTrack, selectTrack, jumpToQueued } from './queue'
import { savePosition } from './storage'
import { watchMediaClock } from './mediaClock'
import { markRegion, watchRegion, type Region } from './section'
import type { Profile, Track } from './model'

export type UpdateProfile = (changes: Partial<Profile> | ((profile: Profile) => Profile)) => void
export type AudioSource = StreamFile | FileSystemFileHandle

type Options = {
  profile: Profile
  update: UpdateProfile
  sources: Map<string, AudioSource>
  unavailable: (track: Track) => void
  notify: (message: string) => void
}

export function usePlayback({ profile, update, sources, unavailable, notify }: Options) {
  const engine = useRef<Player>(null)
  const [online, setOnline] = useState<Broadcast>()
  const [tuner] = useState(() => new Tuner(setOnline))
  const intent = useRef(0)
  const active = useRef<string | undefined>(undefined)
  const advancing = useRef(false)
  const tags = useRef<AbortController>(null)
  const savedAt = useRef(profile.position)
  const [cache, setCache] = useState(idleCache)
  const [buffered, setBuffered] = useState<[number, number][]>([])
  const [region, setRegion] = useState<Region>()
  const [slow, setSlow] = useState(false)
  const [opening, setOpening] = useState<{ item: Track; plan: Profile; at: number }>()
  const [position, setPosition] = useState(profile.position)
  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [peaks, setPeaks] = useState<number[]>([])
  const [cover, setCover] = useState<string>()
  const [sleepUntil, setSleepUntil] = useState(0)
  const [clock, setClock] = useState(0)
  const index = useMemo(() => new Map(profile.tracks.map(track => [track.id, track])), [profile.tracks])
  const track = profile.current ? index.get(profile.current) : undefined
  const duration = track?.duration || 0

  useEffect(() => {
    return () => {
      intent.current++
      tuner.close()
      tags.current?.abort()
      const player = engine.current
      if (player && active.current) savePosition(profile.id, active.current, player.audio.currentTime)
      player?.dispose()
    }
  }, [profile.id])
  useEffect(() => () => { if (cover) URL.revokeObjectURL(cover) }, [cover])
  useEffect(() => {
    engine.current?.apply(profile)
    tuner.apply(profile)
  }, [profile, tuner])
  useEffect(() => {
    const pause = () => tuner.pause()
    window.addEventListener('pagehide', pause)
    return () => window.removeEventListener('pagehide', pause)
  }, [tuner])

  useEffect(() => {
    setSlow(false)
    if (!buffering && !opening) return
    const timer = window.setTimeout(() => setSlow(true), 3500)
    return () => window.clearTimeout(timer)
  }, [buffering, track?.id, opening])
  useEffect(() => {
    if (!sleepUntil) return
    const countdown = () => {
      const now = Date.now()
      setClock(now)
      if (now >= sleepUntil) {
        advancing.current = false
        engine.current?.audio.pause()
        tuner.pause()
        setSleepUntil(0)
        notify('Sleep timer finished. Playback paused.')
      }
    }
    countdown()
    const timer = window.setInterval(countdown, 1000)
    return () => window.clearInterval(timer)
  }, [sleepUntil])

  function setTimer(minutes: number) {
    const now = Date.now()
    setClock(now)
    setSleepUntil(minutes ? now + minutes * 60_000 : 0)
  }

  function release() {
    tuner.close()
    intent.current++
    setOpening(undefined)
    tags.current?.abort()
    active.current = undefined
    advancing.current = false
    engine.current?.stop()
    setRegion(undefined)
    setBuffered([])
    setPeaks([])
    setCover(undefined)
    setPlaying(false)
    setBuffering(false)
  }
  useEffect(() => {
    // A completed refresh may remove the playing file. Retain the rest of the queue.
    if (track || !active.current) return
    release()
    setPosition(0)
  }, [track])

  useEffect(() => {
    const audio = engine.current?.audio
    if (playing && audio) return watchMediaClock(audio, setBuffering)
  }, [playing, track?.id])

  function rememberPosition() {
    if (!track) return
    const audio = engine.current?.audio
    const time = active.current === track.id && audio?.src ? audio.currentTime : position
    savePosition(profile.id, track.id, time)
    update({ position: time })
  }

  useEffect(() => {
    const audio = engine.current?.audio
    if (!playing || !audio || !region?.end) return
    return watchRegion(audio, region.start, region.end)
  }, [region, playing, track?.id])
  useEffect(() => { setRegion(undefined) }, [track?.id])

  function mark(point: 'A' | 'B' | 'clear') {
    if (point === 'clear') { setRegion(undefined); return }
    const audio = engine.current?.audio
    const now = audio?.src && active.current === track?.id ? audio.currentTime : position
    const next = markRegion(region, point, now, duration)
    if (!next || next === region) return
    setRegion(next)
    if (point === 'B') seek(next.start)
  }
  function regionKey(key: string) {
    if (tuner.current || !duration) return false
    if (key === '[') mark('A')
    else if (key === ']') mark('B')
    else if (key === '\\') mark('clear')
    else return false
    return true
  }
  function seek(value: number) {
    if (tuner.current) return tuner.seek(value)
    const time = Math.min(duration, Math.max(0, value))
    if (region?.end && (time < region.start || time >= region.end)) setRegion(undefined)
    if (engine.current?.audio.src) engine.current.audio.currentTime = time
    setPosition(time)
    if (track) savePosition(profile.id, track.id, time)
  }

  function bindAudio(audio: HTMLAudioElement) {
    const readBuffer = () => {
      const ranges = audio.buffered
      setBuffered(Array.from({ length: ranges.length }, (_, i) => [ranges.start(i), ranges.end(i)]))
    }
    audio.onprogress = readBuffer
    audio.onseeked = readBuffer
    audio.onloadeddata = readBuffer
    audio.onemptied = () => setBuffered([])
    audio.onended = () => {
      if (!advancing.current || !audio.ended || !active.current) return
      advancing.current = false
      if (region?.end) {
        // B can coincide with the physical end of the recording.
        audio.currentTime = region.start
        void audio.play().catch(() => { if (audio.error) notify('Press Play to resume this loop.') })
      } else step(1, true)
    }
    audio.onplay = () => {
      if (!active.current || tuner.current || audio.paused) return
      advancing.current = true
      setPlaying(true)
    }
    audio.onplaying = () => {
      if (!active.current || tuner.current || audio.paused) return
      setPlaying(true)
      setBuffering(false)
    }
    audio.onwaiting = () => setBuffering(!audio.paused)
    audio.onpause = () => {
      if (!audio.paused || tuner.current) return
      if (!audio.ended && !audio.error) advancing.current = false
      setPlaying(false)
      setBuffering(false)
      if (active.current && audio.src) savePosition(profile.id, active.current, audio.currentTime)
    }
    audio.ontimeupdate = () => {
      if (!active.current || !audio.src) return
      setPosition(audio.currentTime)
      if (!audio.paused && engine.current) setPeaks(engine.current.sample())
      if (active.current && Math.abs(audio.currentTime - savedAt.current) >= 4) {
        savedAt.current = audio.currentTime
        savePosition(profile.id, active.current, audio.currentTime)
      }
    }
    audio.onloadedmetadata = () => {
      const id = active.current
      if (!id || !Number.isFinite(audio.duration)) return
      const duration = audio.duration
      if (index.get(id)?.duration === duration) return
      update(prev => ({
        ...prev, tracks: prev.tracks.map(item => item.id === id ? { ...item, duration } : item)
      }))
    }
    audio.onerror = () => {
      if (!audio.error || !audio.src) return
      setBuffering(false)
      const player = engine.current
      if (active.current && index.get(active.current)?.driveFile) {
        setPlaying(false)
        advancing.current = false
        notify('Google Drive could not read this track. Retry or reconnect in Music sources.')
        return
      }
      if (player?.stream.streaming && advancing.current) {
        const ticket = intent.current
        void player.retryDirect(audio.currentTime).catch(() => {
          if (intent.current !== ticket) return
          setPlaying(false)
          notify('Press Play to retry or reconnect the folder.')
        })
      } else {
        setPlaying(false)
        notify('This track could not be read. Check the share or try another track.')
      }
    }
  }
  useEffect(() => {
    if (engine.current) bindAudio(engine.current.audio)
  })

  function prepare() {
    if (!engine.current) {
      engine.current = new Player(setCache)
      bindAudio(engine.current.audio)
    }
    engine.current.apply(profile)
    return engine.current
  }

  async function start(plan: Profile, at = 0, selected?: Track) {
    const item = selected ?? index.get(plan.current || '')
    if (!item) return
    const source = sources.get(item.id)
    if (!source) {
      unavailable(item)
      return
    }
    const ticket = ++intent.current
    setOpening({ item, plan, at })
    try {
      const player = prepare()
      void player.context.resume()
      const data = typeof source !== 'string' && 'getFile' in source ? await source.getFile() : source
      if (ticket !== intent.current) return
      setOpening(undefined)
      tuner.close()
      tags.current?.abort()
      const controller = new AbortController()
      tags.current = controller
      advancing.current = true
      active.current = item.id
      savedAt.current = at
      setPosition(at)
      setBuffered([])
      setBuffering(true)
      setPeaks([])
      setCover(undefined)
      notify('')
      const { current, history, remaining, requests, playingList, playingFolder, playingMatches, playingMix } = plan
      update({ current, history, remaining, requests, playingList, playingFolder, playingMatches, playingMix, position: at })
      savePosition(profile.id, item.id, at)
      await player.load(data, item.id, at)
      if (ticket !== intent.current) return
      // Wait until playback has opened the worker stream before sharing it with the tag reader.
      const tagSource = player.stream.streaming || !(data instanceof File) ? player.audio.src : data
      void readTags(tagSource, item, controller.signal).then(result => {
        if (!result || controller.signal.aborted || ticket !== intent.current) return
        if (result.cover) setCover(URL.createObjectURL(result.cover))
        const details = result.details
        if (details.title !== item.title || details.artist !== item.artist || details.album !== item.album) {
          update(prev => ({
            ...prev, tracks: prev.tracks.map(t => t.id === item.id ? { ...t, ...details } : t)
          }))
        }
      }).catch(() => {})
    } catch (err) {
      if (ticket !== intent.current) return
      setOpening(undefined)
      if (err instanceof DOMException && err.name === 'AbortError') return
      setBuffering(false)
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        notify('Press Play to allow audio in this browser.')
      } else if (err instanceof DOMException && ['NotFoundError', 'NotReadableError', 'SecurityError'].includes(err.name)) {
        unavailable(item)
      } else if (item.driveFile && !engine.current?.stream.streaming) {
        setPlaying(false)
        notify('Allow service workers and reload to stream from Google Drive, or use Drive for desktop.')
      } else if (!engine.current?.stream.streaming && engine.current?.audio.error) {
        notify('Could not play ' + item.title + '. Check the file or reconnect its folder.')
      }
    }
  }

  function play(id: string, list: string, folder?: string, matches?: string[], mix?: string) {
    if (tuner.current && id === profile.current && list !== 'queue') return start(profile, position)
    const scope = profile.playingMatches
    const sameResults = matches === scope || (matches && scope && matches.length === scope.length &&
      matches.every((key, i) => key === scope[i]))
    if (!tuner.current && id === profile.current && list === profile.playingList && list !== 'queue' && folder === profile.playingFolder && mix === profile.playingMix && sameResults) {
      return playPause()
    }
    return start(list === 'queue' ? jumpToQueued(profile, id) : selectTrack(profile, id, list, folder, matches, mix))
  }

  function playImported(imported: Profile, first: Track) {
    return start(selectTrack(imported, first.id, imported.list), 0, first)
  }

  function jump(id: string) {
    if (!index.has(id)) return
    if (id === track?.id) {
      if (tuner.current) return start(profile, position)
      if (!playing) return playPause()
      return
    }
    if (!track && !profile.requests.length && !profile.remaining.length) return start(selectTrack(profile, id, 'library'))
    return start(playOnce(profile, id))
  }

  function tune(station: Station) {
    if (station.kind === 'site') return
    const player = prepare()
    // A folder handle may still be awaiting permission or I/O. Supersede
    // that request even when changing stations within the tuner.
    intent.current++
    setOpening(undefined)
    if (!tuner.current) {
      const at = active.current === track?.id && player.audio.src ? player.audio.currentTime : position
      rememberPosition()
      setPosition(at)
      tags.current?.abort()
      active.current = undefined
      advancing.current = false
      player.stop(profile.clearOnChange)
      setPlaying(false)
      setBuffering(false)
      setBuffered([])
      setRegion(undefined)
    }
    notify('')
    tuner.tune(player, profile, station)
  }
  async function playPause() {
    if (opening) {
      intent.current++
      setOpening(undefined)
      return
    }
    if (tuner.current) return tuner.toggle()
    const player = engine.current
    if (player?.audio.src && active.current === profile.current && !player.audio.error) {
      if (!player.audio.paused) {
        advancing.current = false
        player.audio.pause()
        // The final timeupdate is asynchronous. Freeze both displays immediately.
        setPosition(player.audio.currentTime)
        return
      }
      try {
        void player.context.resume()
        await player.audio.play()
      } catch {
        notify('Check the file or reconnect its source.')
      }
    } else if (track) await start(profile, position)
    else step(1)
  }

  function step(direction: number, ended = false) {
    if (tuner.current) {
      if (!ended) {
        const channel = nextStation(profile.stations, tuner.current.item, direction)
        if (channel) tune(channel)
      }
      return
    }
    const next = direction > 0 ? nextTrack(profile, sources, ended) : previousTrack(profile)
    if (next) void start(next)
    else if (ended) {
      seek(0)
      if ([...profile.requests, ...profile.remaining].some(id => !sources.has(id))) {
        notify('Some upcoming tracks are unavailable. Reconnect their folders in Music sources.')
      }
    }
  }

  const visible = online?.track ?? track
  const loadingOnline = online && (online.status === 'connecting' || online.status === 'waiting')
  let loading: Reading | undefined
  if (opening) loading = { label: 'Opening file', item: opening.item.path }
  else if (loadingOnline) {
    loading = online.live ? { label: online.status === 'connecting' ? 'Connecting' : 'Buffering', item: online.item.name }
      : bufferedReading(online.item.name, online.buffered, online.duration)
  }
  else if (!online && buffering && track) {
    const transfer = cache.transfer
    loading = transfer ? {
      label: 'Reading audio', item: track.path, ...transfer,
      detail: readSize(transfer.done) + ' / ' + readSize(transfer.total) + ' · Audio block'
    } : bufferedReading(track.path, buffered, duration)
  }
  const elapsed = online?.position ?? position
  const running = online ? online.status !== 'paused' && online.status !== 'error' : playing
  const controls = useRef({ playPause, step, seek, position: elapsed, running })
  useEffect(() => { controls.current = { playPause, step, seek, position: elapsed, running } })
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const session = navigator.mediaSession
    const commands: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
      play: () => { if (!controls.current.running) void controls.current.playPause() },
      pause: () => { advancing.current = false; tuner.pause(); engine.current?.audio.pause() },
      previoustrack: () => controls.current.step(-1),
      nexttrack: () => controls.current.step(1),
      seekbackward: ({ seekOffset }) => controls.current.seek(controls.current.position - (seekOffset || 5)),
      seekforward: ({ seekOffset }) => controls.current.seek(controls.current.position + (seekOffset || 5)),
      seekto: ({ seekTime }) => { if (seekTime !== undefined) controls.current.seek(seekTime) }
    }
    const bind = (clear: boolean) => {
      for (const action of Object.keys(commands) as MediaSessionAction[]) {
        try { session.setActionHandler(action, clear ? null : commands[action]!) } catch { /* Unsupported action. */ }
      }
    }
    bind(false)
    return () => bind(true)
  }, [])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const track = visible
    navigator.mediaSession.playbackState = running ? 'playing' : track ? 'paused' : 'none'
    if ('MediaMetadata' in window) {
      navigator.mediaSession.metadata = track ? new MediaMetadata({
        title: track.title, artist: track.artist || '', album: track.album || '',
        artwork: [{ src: (!online && cover) || new URL('./cover.webp', document.baseURI).href }]
      }) : null
    }
    return () => { navigator.mediaSession.metadata = null }
  }, [visible, cover, !!online, running])

  return {
    track: visible, index, duration: online?.duration ?? duration, position: elapsed,
    clock: () => tuner.current ? tuner.time : engine.current?.audio.src ? engine.current.audio.currentTime : position,
    localPosition: position, playing: running, cover: online ? undefined : cover,
    peaks: online ? [] : peaks, buffered: online?.buffered ?? buffered, engine, cache,
    buffering: online ? online.status === 'connecting' || online.status === 'waiting' : buffering,
    loading, slow: !online && slow,
    online, tune, jump,
    leaveOnline: () => { intent.current++; tuner.close() },
    stationStep: online && nextStation(profile.stations, online.item, 1),
    retry: () => tuner.current ? tuner.retry() : opening ? start(opening.plan, opening.at, opening.item) : start(profile, position),
    seek, play, playPause, playImported, step, rememberPosition, release, region, mark, regionKey,
    tap(finish: Profile['finish']) {
      if (profile.muted || !profile.volume) return
      const player = engine.current ?? prepare()
      player.tap(finish)
    },
    timer: sleepUntil ? Math.max(0, Math.ceil((sleepUntil - clock) / 1000)) : 0, setTimer
  }
}
