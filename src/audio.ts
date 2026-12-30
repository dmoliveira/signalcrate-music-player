import { fillImpulse, impact, impulseLength, spaceLevels, type Space } from './acoustics'
import { bands, type Finish, type Profile } from './model'
import { saturationCurve, stages, toneSettings } from './sound'
import { StreamSession, type CacheState, type StreamFile } from './stream'

export class Player {
  readonly audio = new Audio()
  readonly context = new AudioContext()
  readonly analyzer = this.context.createAnalyser()
  private filters = bands.map(frequency => {
    const filter = this.context.createBiquadFilter()
    filter.type = 'peaking'
    filter.frequency.value = frequency
    filter.Q.value = 1.2
    return filter
  })
  private toneFilters = stages.map(([type, frequency, q]) => {
    const filter = this.context.createBiquadFilter()
    filter.type = type
    filter.frequency.value = frequency
    filter.Q.value = q
    return filter
  })
  private trim = this.context.createGain()
  private dry = this.context.createGain()
  private wet = this.context.createGain()
  private saturation = this.context.createWaveShaper()
  private bus = this.context.createGain()
  private direct = this.context.createGain()
  private room?: { space: Space; node: ConvolverNode; send: GainNode }
  private space?: Space
  private mix = 0
  private impulse?: { space: Space; data: AudioBuffer }
  private gain = this.context.createGain()
  private feedback = this.context.createGain()
  private taps = new Map<Finish, AudioBuffer>()
  private parameters = new Map<AudioParam, number>()
  readonly stream: StreamSession
  private online?: HTMLAudioElement
  private rate = 1
  private batch = 4
  private limit = 0
  private clearOnChange = true
  private file?: StreamFile
  private id = ''
  private peaks = new Float32Array(320)
  private signal = new Float32Array(2048)
  private previousSample = -1
  constructor(report: (state: CacheState) => void) {
    this.stream = new StreamSession(report)
    this.audio.preload = 'metadata'
    this.audio.addEventListener('seeking', () => {
      this.previousSample = -1
      this.releaseRoom(true)
    })
    this.audio.addEventListener('seeked', () => this.applyRoom())
    this.audio.addEventListener('playing', () => this.applyRoom())
    this.audio.addEventListener('pause', () => { if (this.audio.paused) this.releaseRoom(true) })
    this.analyzer.fftSize = 2048
    const source = this.context.createMediaElementSource(this.audio)
    let node: AudioNode = source
    for (const filter of this.filters) node = node.connect(filter)
    for (const filter of this.toneFilters) node = node.connect(filter)
    node.connect(this.trim)
    this.saturation.curve = saturationCurve()
    this.trim.connect(this.dry).connect(this.bus)
    this.trim.connect(this.saturation).connect(this.wet).connect(this.bus)
    this.bus.connect(this.direct).connect(this.gain)
    this.feedback.connect(this.context.destination)
    this.gain.connect(this.analyzer).connect(this.context.destination)
  }
  private smooth(param: AudioParam, target: number) {
    if (this.parameters.get(param) === target) return
    if (this.parameters.has(param)) param.setTargetAtTime(target, this.context.currentTime, .012)
    else param.value = target
    this.parameters.set(param, target)
  }
  private releaseRoom(immediate = false) {
    const room = this.room
    if (!room) return
    this.room = undefined
    const disconnect = () => {
      this.bus.disconnect(room.node)
      room.node.disconnect()
      room.send.disconnect()
    }
    if (immediate) disconnect()
    else {
      room.send.gain.setTargetAtTime(0, this.context.currentTime, .012)
      window.setTimeout(disconnect, 100)
    }
  }
  private applyRoom() {
    const space = this.space
    const { direct, reflected } = spaceLevels(space ? this.mix : 0)
    this.smooth(this.direct.gain, direct)
    if (!space || !reflected || this.room?.space !== space) this.releaseRoom()
    const transport = this.online ?? this.audio
    if (!space || !reflected || transport.paused || transport.seeking) return
    if (!this.room) {
      // Cache only the current stereo response. A seek starts a fresh convolver
      // so the old track's tail never plays over the new position.
      if (this.impulse?.space !== space) {
        const rate = this.context.sampleRate
        const data = this.context.createBuffer(2, impulseLength(space, rate), rate)
        for (let ch = 0; ch < 2; ch++) fillImpulse(data.getChannelData(ch), space, rate, ch)
        this.impulse = { space, data }
      }
      const node = this.context.createConvolver()
      node.normalize = false
      node.buffer = this.impulse.data
      const send = this.context.createGain()
      send.gain.value = 0
      this.bus.connect(node).connect(send).connect(this.gain)
      this.room = { space, node, send }
    }
    this.room.send.gain.setTargetAtTime(reflected, this.context.currentTime, .012)
  }
  // A user-opened, CORS-enabled stream shares the local DSP chain. A native
  // fallback gets its own element and is never connected to Web Audio.
  connectOnline(audio: HTMLAudioElement) {
    const source = this.context.createMediaElementSource(audio)
    this.online = audio
    source.connect(this.filters[0])
    const open = () => this.applyRoom()
    const reset = () => this.releaseRoom(true)
    audio.addEventListener('playing', open)
    audio.addEventListener('seeked', open)
    audio.addEventListener('seeking', reset)
    audio.addEventListener('pause', reset)
    return () => {
      audio.removeEventListener('playing', open)
      audio.removeEventListener('seeked', open)
      audio.removeEventListener('seeking', reset)
      audio.removeEventListener('pause', reset)
      source.disconnect()
      if (this.online === audio) {
        this.online = undefined
        reset()
      }
    }
  }
  // Parallel metering is connected only while the tape display is visible.
  stereo() {
    const split = this.context.createChannelSplitter(2)
    // Match a stereo speaker mix so mono recordings drive both needles.
    const stereo = this.context.createGain()
    stereo.channelCount = 2
    stereo.channelCountMode = 'explicit'
    this.gain.connect(stereo).connect(split)
    const meters = [0, 1].map(channel => {
      const node = this.context.createAnalyser()
      node.fftSize = 2048
      split.connect(node, channel)
      return node
    })
    return { meters, close: () => { this.gain.disconnect(stereo); stereo.disconnect(); split.disconnect() } }
  }
  tap(finish: Finish) {
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    let buffer = this.taps.get(finish)
    if (!buffer) {
      const rate = this.context.sampleRate
      const samples = impact(finish, rate)
      buffer = this.context.createBuffer(1, samples.length, rate)
      buffer.copyToChannel(samples, 0)
      this.taps.set(finish, buffer)
    }
    const click = this.context.createBufferSource()
    click.buffer = buffer
    click.connect(this.feedback)
    click.start()
  }
  apply(profile: Profile) {
    // Changing both rate properties on a playing WebKit stream can stall its clock.
    this.rate = profile.rate
    if (this.audio.src && this.audio.playbackRate !== this.rate) this.audio.playbackRate = this.rate
    const limit = profile.cacheMiB * 1024 * 1024
    if (this.limit !== limit || this.batch !== profile.networkBlocks) this.stream.resize(limit, profile.networkBlocks)
    if (!this.clearOnChange && profile.clearOnChange) this.stream.trim()
    this.batch = profile.networkBlocks
    this.limit = limit
    this.clearOnChange = profile.clearOnChange
    this.filters.forEach((filter, i) => {
      this.smooth(filter.gain, profile.eq ? profile.gains[i] : 0)
    })
    const tone = toneSettings(profile)
    this.toneFilters.forEach((filter, i) => this.smooth(filter.gain, tone.gains[i]))
    this.smooth(this.trim.gain, 10 ** (tone.trim / 20))
    this.smooth(this.dry.gain, 1 - tone.wet)
    this.smooth(this.wet.gain, tone.wet)
    const space = profile.ambience ? profile.space : undefined
    if (space !== this.space || profile.mix !== this.mix) {
      this.space = space
      this.mix = profile.mix
      this.applyRoom()
    }
    this.smooth(this.feedback.gain, profile.muted ? 0 : profile.volume * .12)
    const db = profile.eq ? profile.preamp : 0
    this.smooth(this.gain.gain, profile.muted ? 0 : profile.volume * 10 ** (db / 20))
  }
  stop(clear = true) {
    this.releaseRoom(true)
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.stream.close(clear)
    this.file = undefined
    this.peaks.fill(0)
    this.previousSample = -1
  }
  load(file: StreamFile, id: string, position: number, direct = false) {
    this.stop(this.clearOnChange)
    this.file = file
    this.id = id
    if (this.audio.defaultPlaybackRate !== this.rate) this.audio.defaultPlaybackRate = this.rate
    this.audio.src = this.stream.open(file, id, this.limit, this.batch, this.clearOnChange, direct)
    if (this.audio.playbackRate !== this.rate) this.audio.playbackRate = this.rate
    if (position > 0) this.audio.currentTime = position
    return this.audio.play()
  }
  async retryDirect(position: number) {
    if (!this.file || !this.stream.streaming) return false
    const file = this.file
    if (typeof file !== 'string' && !(file instanceof File)) throw new Error('Reconnect Google Drive')
    await this.load(file, this.id, position, true)
    return true
  }
  // Sample only the audio that is already being played. No second file read.
  sample() {
    const { currentTime, duration, paused } = this.audio
    if (!paused && duration > 0 && Number.isFinite(duration)) {
      this.analyzer.getFloatTimeDomainData(this.signal)
      let peak = 0
      for (const value of this.signal) peak = Math.max(peak, Math.abs(value))
      const i = Math.min(this.peaks.length - 1, Math.floor(currentTime / duration * this.peaks.length))
      // Fill gaps between clock ticks on short tracks, without drawing over a seek.
      const continuous = this.previousSample >= 0 && currentTime - this.previousSample <= this.audio.playbackRate
      const from = continuous ? Math.floor(this.previousSample / duration * this.peaks.length) : i
      for (let j = Math.min(i, from); j <= i; j++) this.peaks[j] = Math.max(peak, this.peaks[j])
      this.previousSample = currentTime
    }
    return Array.from(this.peaks)
  }
  dispose() {
    this.stop()
    this.stream.dispose()
    void this.context.close()
  }
}
