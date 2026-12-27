import { bands, type Profile } from './model'
import { saturationCurve, stages, toneSettings } from './sound'
import { StreamSession } from './stream'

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
  private gain = this.context.createGain()
  private parameters = new Map<AudioParam, number>()
  readonly stream: StreamSession
  private limit = 0
  private clearOnChange = true
  private file?: File | string
  private id = ''
  private peaks = new Float32Array(320)
  private signal = new Float32Array(2048)
  private previousSample = -1
  constructor(report: (bytes: number, cached: boolean) => void) {
    this.stream = new StreamSession(report)
    this.audio.preload = 'metadata'
    this.audio.addEventListener('seeking', () => { this.previousSample = -1 })
    this.analyzer.fftSize = 2048
    const source = this.context.createMediaElementSource(this.audio)
    let node: AudioNode = source
    for (const filter of this.filters) node = node.connect(filter)
    for (const filter of this.toneFilters) node = node.connect(filter)
    node.connect(this.trim)
    this.saturation.curve = saturationCurve()
    this.trim.connect(this.dry).connect(this.gain)
    this.trim.connect(this.saturation).connect(this.wet).connect(this.gain)
    this.gain.connect(this.analyzer).connect(this.context.destination)
  }
  private smooth(param: AudioParam, target: number) {
    if (this.parameters.get(param) === target) return
    if (this.parameters.has(param)) param.setTargetAtTime(target, this.context.currentTime, .012)
    else param.value = target
    this.parameters.set(param, target)
  }
  apply(profile: Profile) {
    if (this.audio.defaultPlaybackRate !== profile.rate) this.audio.defaultPlaybackRate = profile.rate
    if (this.audio.playbackRate !== profile.rate) this.audio.playbackRate = profile.rate
    const limit = profile.cacheMiB * 1024 * 1024
    if (this.limit !== limit) this.stream.resize(limit)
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
    const db = profile.eq ? profile.preamp : 0
    this.smooth(this.gain.gain, profile.muted ? 0 : profile.volume * 10 ** (db / 20))
  }
  stop(clear = true) {
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.stream.close(clear)
    this.file = undefined
    this.peaks.fill(0)
    this.previousSample = -1
  }
  load(file: File | string, id: string, position: number, direct = false) {
    this.stop(this.clearOnChange)
    this.file = file
    this.id = id
    this.audio.src = this.stream.open(file, id, this.limit, this.clearOnChange, direct)
    if (position > 0) this.audio.currentTime = position
    return this.audio.play()
  }
  async retryDirect(position: number) {
    if (!this.file || !this.stream.streaming) return false
    const file = this.file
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
