import type { Player } from './audio'
import type { Profile, Track } from './model'
import { makeStation, type Station } from './online.ts'
import { rainwave, rainwaveOgg, watchRainwave } from './rainwave.ts'

export type Broadcast = {
  item: Station; track: Track; direct: boolean; live: boolean
  status: 'connecting' | 'playing' | 'waiting' | 'paused' | 'error'
  position: number; duration: number; buffered: [number, number][]; problem?: string
}

type Settings = Pick<Profile, 'muted' | 'volume' | 'rate'>
type Graph = Pick<Player, 'connectOnline' | 'context'>

// The tuner owns one transient transport. It has no references to the file
// queue, saved positions, service worker, or launcher. Late media events from
// a previous station cannot restart a stream or update a replacement.
export class Tuner {
  private audio?: HTMLAudioElement
  private player?: Graph
  private detach?: () => void
  private stopMetadata?: () => void
  private timeout?: ReturnType<typeof setTimeout>
  private settings: Settings = { muted: true, volume: 0, rate: 1 }
  private report: (session?: Broadcast) => void
  current?: Broadcast

  constructor(report: (session?: Broadcast) => void) { this.report = report }

  private patch(change: Partial<Broadcast>) {
    if (this.current) {
      this.current = { ...this.current, ...change }
      this.report(this.current)
    }
  }

  tune(player: Graph, settings: Settings, input: Station) {
    const item = makeStation(input.kind, input.url, input.name)
    if (!item || item.kind === 'site') return
    this.disconnect()
    this.player = player
    this.apply(settings)
    this.current = {
      item, direct: false, status: 'connecting', live: item.kind === 'radio',
      track: { id: crypto.randomUUID(), title: item.name, path: item.name, source: new URL(item.url).host },
      duration: 0, position: 0, buffered: []
    }
    this.retry()
  }

  private disconnect() {
    clearTimeout(this.timeout)
    this.stopMetadata?.()
    this.stopMetadata = undefined
    this.detach?.()
    this.detach = undefined
    const previous = this.audio
    this.audio = undefined
    if (previous) {
      previous.pause()
      previous.removeAttribute('src')
      previous.load()
    }
  }
  close() {
    this.disconnect()
    this.player = undefined
    if (this.current) {
      this.current = undefined
      this.report(undefined)
    }
  }

  apply({ muted, volume, rate }: Settings) {
    this.settings = { muted, volume, rate }
    const audio = this.audio
    if (!audio || !this.current) return
    const nextRate = this.current.live ? 1 : rate
    if (audio.playbackRate !== nextRate) audio.playbackRate = nextRate
    // The graph already controls volume for processed audio.
    if (this.current.direct) {
      audio.muted = muted || volume === 0
      audio.volume = Math.max(0, Math.min(1, volume))
    }
  }

  private waitForAudio(audio: HTMLAudioElement, message: string) {
    clearTimeout(this.timeout)
    this.timeout = setTimeout(() => {
      if (this.audio === audio && (this.current?.status === 'connecting' || this.current?.status === 'waiting')) {
        this.failure(message)
      }
    }, 18000)
  }

  private failure(message: string) {
    this.disconnect()
    this.patch({ status: 'error', buffered: [], problem: message })
  }

  private connect(direct: boolean, alternate = false) {
    const session = this.current
    const player = this.player
    if (!session || !player) return
    this.disconnect()
    const ocRemix = session.live && session.item.url === rainwave.url
    this.patch({ status: 'connecting', direct, problem: undefined, buffered: [],
      position: session.live ? 0 : session.position,
      track: ocRemix ? { ...session.track, title: session.item.name, artist: undefined, album: undefined } : session.track })
    const audio = new Audio()
    this.audio = audio
    audio.preload = 'none'
    if (!direct) {
      audio.crossOrigin = 'anonymous'
      try {
        this.detach = player.connectOnline(audio)
        void player.context.resume().catch(() => {})
      } catch {
        this.connect(true)
        return
      }
    }
    let started = false
    const failed = () => {
      if (this.audio !== audio) return
      // Browsers report a missing CORS grant as a media error. A fresh,
      // unprocessed element can still play a public stream in native mode.
      if (!direct && !started && audio.error?.code !== 3) {
        this.connect(true)
        return
      }
      if (ocRemix && !started && !alternate && audio.canPlayType?.('audio/ogg; codecs="vorbis"')) {
        this.connect(true, true)
        return
      }
      this.failure(started ? 'Stream interrupted. Retry to reconnect.' :
        'Could not play this address. Try a direct audio link or open the website.')
    }
    this.waitForAudio(audio, 'No audio received. Check the address or retry.')
    audio.onerror = failed
    audio.onloadedmetadata = () => {
      if (this.audio !== audio) return
      if (session.live || audio.duration === Infinity) {
        this.patch({ live: true, duration: 0 })
        this.apply(this.settings)
      } else if (Number.isFinite(audio.duration) && audio.duration > 0) {
        this.patch({ duration: audio.duration })
        if (session.position > 0 && session.position < audio.duration) audio.currentTime = session.position
      }
    }
    audio.ondurationchange = () => {
      if (this.audio === audio && !this.current?.live && Number.isFinite(audio.duration)) {
        this.patch({ duration: audio.duration })
      }
    }
    const readBuffer = () => {
      if (this.audio !== audio || audio.ended || !Number.isFinite(audio.currentTime)) return
      const buffered: [number, number][] = []
      if (!this.current?.live) {
        for (let i = 0; i < audio.buffered.length; i++) buffered.push([audio.buffered.start(i), audio.buffered.end(i)])
      }
      this.patch({ position: audio.currentTime, buffered })
    }
    audio.ontimeupdate = readBuffer
    if (!session.live) audio.onprogress = readBuffer
    audio.onplaying = () => {
      if (this.audio !== audio || audio.paused) return
      if (!started && ocRemix) {
        this.stopMetadata = watchRainwave(song => {
          if (this.audio !== audio || !this.current) return
          this.patch({ track: { ...this.current.track, ...song } })
        })
      }
      started = true
      clearTimeout(this.timeout)
      this.patch({ status: 'playing' })
    }
    audio.onwaiting = () => {
      if (this.audio !== audio || !started || audio.paused || this.current?.status === 'waiting') return
      this.patch({ status: 'waiting' })
      this.waitForAudio(audio, 'The stream stopped sending audio. Retry to reconnect.')
    }
    audio.onpause = () => {
      if (this.audio === audio && audio.paused && !audio.ended && !audio.error) this.pause()
    }
    audio.onended = () => {
      if (this.audio !== audio) return
      if (this.current?.live) this.failure('The broadcast ended. Retry to reconnect.')
      else {
        this.disconnect()
        this.patch({ status: 'paused', position: 0, buffered: [] })
      }
    }
    audio.src = alternate ? rainwaveOgg : session.item.url
    this.apply(this.settings)
    void audio.play().catch(error => {
      if (this.audio !== audio) return
      if (error?.name === 'NotAllowedError') this.failure('Playback needs a click. Press Play to connect.')
      else failed()
    })
  }

  pause() {
    if (!this.current || ['paused', 'error'].includes(this.current.status)) return
    clearTimeout(this.timeout)
    // Closing a live stream stops network use immediately. Play rejoins live.
    if (this.current.live || this.current.status === 'connecting') this.disconnect()
    else this.audio?.pause()
    this.patch({ status: 'paused' })
  }
  toggle() {
    const session = this.current
    if (!session) return
    if (session.status === 'error') this.retry()
    else if (session.status === 'paused' && !this.audio) this.connect(session.direct)
    else if (session.status === 'paused' && this.audio) {
      const audio = this.audio
      void this.player?.context.resume().catch(() => {})
      this.patch({ status: 'waiting' })
      this.waitForAudio(audio, 'The recording did not resume. Retry to reconnect.')
      void audio.play().catch(error => {
        if (this.audio === audio && error.name !== 'AbortError') this.failure('Press Play to reconnect.')
      })
    } else this.pause()
  }
  seek(at: number) {
    if (!this.current || this.current.live || !this.current.duration || !Number.isFinite(at)) return
    const position = Math.max(0, Math.min(at, this.current.duration))
    if (this.audio) this.audio.currentTime = position
    this.patch({ position })
  }
  get time() { return this.audio?.currentTime ?? this.current?.position ?? 0 }
  retry() { this.connect(!!this.current?.live && this.current.item.url === rainwave.url) }
}
