import { bands, type Profile } from './model'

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
  private gain = this.context.createGain()
  private url?: string
  private generation = 0
  constructor() {
    this.analyzer.fftSize = 2048
    const source = this.context.createMediaElementSource(this.audio)
    let node: AudioNode = source
    for (const filter of this.filters) node = node.connect(filter)
    node.connect(this.gain).connect(this.analyzer).connect(this.context.destination)
  }
  apply(profile: Profile) {
    this.filters.forEach((filter, i) => {
      filter.gain.value = profile.eq ? profile.gains[i] : 0
    })
    const db = profile.eq ? profile.preamp : 0
    this.gain.gain.value = profile.muted ? 0 : profile.volume * 10 ** (db / 20)
  }
  stop() {
    this.generation++
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = undefined
  }
  async load(file: File, position: number, peaks: (values: number[]) => void) {
    this.stop()
    const ticket = this.generation
    this.url = URL.createObjectURL(file)
    this.audio.src = this.url
    if (position > 0) this.audio.currentTime = position
    await this.audio.play()
    if (file.size > 24 * 1024 * 1024) return
    // The media element streams playback. Analysis is optional and bounded.
    try {
      const buffer = await this.context.decodeAudioData(await file.arrayBuffer())
      if (ticket !== this.generation) return
      const data = buffer.getChannelData(0)
      const values = Array.from({ length: 320 }, (_, i) => {
        let peak = 0
        const start = Math.floor(i * data.length / 320)
        const end = Math.floor((i + 1) * data.length / 320)
        for (let j = start; j < end; j += 8) peak = Math.max(peak, Math.abs(data[j]))
        return peak
      })
      const max = Math.max(0.01, ...values)
      peaks(values.map(value => value / max))
    } catch {
      // Some browser codecs work with audio elements but cannot be decoded for a preview.
    }
  }
  dispose() {
    this.stop()
    void this.context.close()
  }
}
