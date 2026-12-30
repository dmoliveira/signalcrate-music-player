import type { Station } from './online.ts'

// Rainwave publishes the OC ReMix relay for station 2 in its external-player M3U.
export const rainwave: Station = {
  name: 'OC ReMix Radio', kind: 'radio', url: 'https://relay.rainwave.cc/ocremix.mp3'
}
export const rainwavePage = 'https://rainwave.cc/ocremix/'
export const rainwaveOgg = 'https://relay.rainwave.cc/ocremix.ogg'

export function rainwaveLink(url: URL) {
  return url.href === rainwave.url || url.href === rainwavePage || url.href === rainwavePage.slice(0, -1)
}

type NowPlaying = { title: string; artist?: string; album?: string }
type Schedule = {
  all_stations_info?: Record<string, { title?: string; artists?: string; album?: string }>
  sched_current?: { sid: number; end: number }
  api_info?: { time: number }
}

function label(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 200) || undefined : undefined
}

// Use the current programme summary, since the election also lists songs that
// did not win. Poll only during playback. A metadata outage must not stop audio.
export function watchRainwave(show: (song: NowPlaying) => void) {
  const request = new AbortController()
  let timer: ReturnType<typeof setTimeout>
  async function refresh() {
    let delay = 60000
    try {
      const response = await fetch('https://rainwave.cc/api4/info?sid=2', {
        mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)])
      })
      if (!response.ok) return
      const data: Schedule = await response.json()
      if (request.signal.aborted) return
      const current = data.all_stations_info?.['2']
      const title = label(current?.title)
      if (title) show({ title, artist: label(current?.artists), album: label(current?.album) })
      // Use the provider's clock and allow a few seconds for the relay to catch up.
      if (data.sched_current?.sid === 2 && data.api_info) {
        const remaining = data.sched_current.end - data.api_info.time
        if (Number.isFinite(remaining)) delay = Math.max(15000, Math.min(120000, (remaining + 5) * 1000))
      }
    } catch {
      // Keep the last known title and try again later.
    } finally {
      if (!request.signal.aborted) timer = setTimeout(refresh, delay)
    }
  }
  void refresh()
  return () => {
    request.abort()
    clearTimeout(timer)
  }
}
