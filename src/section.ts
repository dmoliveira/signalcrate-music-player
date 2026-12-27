// A region is session-local. It never modifies the audio file or playlist.
export type Region = { start: number; end?: number }
export const minimumRegion = .5

export function markRegion(region: Region | undefined, point: 'A' | 'B', time: number, duration: number) {
  if (!Number.isFinite(time) || time < 0 || time > duration) return region
  if (point === 'A') return duration - time >= minimumRegion ? { start: time } : region
  if (!region || time - region.start < minimumRegion) return region
  return { start: region.start, end: time }
}

// A single deadline follows the media clock. A buffer stall or seek suspends it.
// Use timeupdate as a fallback when background tabs throttle timers.
export function watchRegion(audio: HTMLAudioElement, start: number, end: number) {
  const source = audio.src
  let timer: ReturnType<typeof setTimeout> | undefined
  function stop() {
    clearTimeout(timer)
    timer = undefined
  }
  function sync() {
    stop()
    if (audio.src !== source || audio.paused || audio.seeking || audio.ended || audio.readyState < 3) return
    const remaining = end - audio.currentTime
    if (remaining <= 0) {
      audio.currentTime = start
      return
    }
    const delay = remaining * 1000 / audio.playbackRate
    timer = setTimeout(sync, Math.max(12, Math.min(delay, 60_000)))
  }
  const startEvents = ['playing', 'timeupdate', 'seeked', 'ratechange']
  const stopEvents = ['pause', 'waiting', 'seeking', 'emptied', 'ended']
  for (const event of startEvents) audio.addEventListener(event, sync)
  for (const event of stopEvents) audio.addEventListener(event, stop)
  sync()
  return () => {
    stop()
    for (const event of startEvents) audio.removeEventListener(event, sync)
    for (const event of stopEvents) audio.removeEventListener(event, stop)
  }
}
