// Some WebKit transports can stop advancing just after a speed change without
// firing 'waiting'. Track progress, never wall-clock playback position.
export function watchMediaClock(audio: HTMLAudioElement, stalled: (value: boolean) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let position = audio.currentTime
  let attempted = false
  let reported = false
  function stop() {
    clearTimeout(timer)
    timer = undefined
  }
  function playing() {
    return !!audio.src && !audio.paused && !audio.ended && !audio.error
  }
  function check() {
    timer = undefined
    if (!playing()) return
    if (Math.abs(audio.currentTime - position) > .04) return progress()
    // Restart the running transport once, without replacing its source.
    // A same-time seek can fire 'seeked' yet leave WebKit's clock frozen.
    if (!attempted && !audio.seeking && audio.readyState >= 3) {
      attempted = true
      try {
        timer = setTimeout(check, 2200)
        audio.pause()
        void audio.play().catch(() => { /* A blocked resume leaves the regular Play button available. */ })
        return
      } catch {
        stop()
      }
    }
    reported = true
    stalled(true)
  }
  function progress() {
    if (!playing()) return stop()
    if (Math.abs(audio.currentTime - position) > .04) {
      position = audio.currentTime
      attempted = false
      if (reported) { reported = false; stalled(false) }
      stop()
    }
    if (!timer && !reported) timer = setTimeout(check, 2200)
  }
  function reset(event: Event) {
    // The recovery pause event can arrive after the immediate play call.
    if (event.type === 'pause' && !audio.paused) return
    stop()
    attempted = reported = false
    position = audio.currentTime
  }
  const events = ['playing', 'timeupdate', 'seeked', 'ratechange']
  const ending = ['pause', 'ended', 'emptied', 'error']
  for (const event of events) audio.addEventListener(event, progress)
  for (const event of ending) audio.addEventListener(event, reset)
  progress()
  return () => {
    stop()
    for (const event of events) audio.removeEventListener(event, progress)
    for (const event of ending) audio.removeEventListener(event, reset)
  }
}
