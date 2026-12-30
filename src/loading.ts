import { formatTime } from './model.ts'
import { trackCount } from './catalog.ts'

export type Reading = {
  label: string; item?: string; detail?: string
  done?: number; total?: number; started?: number; buffered?: boolean
}

export function folderReading(folder: string, done = 0, tracks = 0, total?: number, path?: string): Reading {
  const item = path && path !== folder ? path : folder
  const count = total ? done.toLocaleString() + ' of ' + total.toLocaleString() + ' folders found'
    : done.toLocaleString() + (done === 1 ? ' folder' : ' folders')
  return { label: 'Scanning folders', item, detail: count + ' · ' + trackCount(tracks), done, total }
}

export function readSize(bytes: number) {
  return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MiB'
    : Math.round(bytes / 1024).toLocaleString() + ' KiB'
}

// Browsers may stop reading once enough audio is buffered for playback.
export function bufferedReading(item: string, ranges: [number, number][], duration: number): Reading {
  const task: Reading = { label: 'Buffering', item }
  if (!Number.isFinite(duration) || duration <= 0 || !ranges.length) return task
  const done = ranges.reduce((sum, [start, end]) => sum + Math.max(0, Math.min(duration, end) - start), 0)
  if (!done) return task
  return { ...task, done: Math.min(duration, done), total: duration, buffered: true,
    detail: formatTime(done) + ' of ' + formatTime(duration) + ' buffered' }
}

export function progressText(task: Reading, elapsed: number) {
  const { done, total } = task
  const seconds = Math.max(0, elapsed / 1000)
  const since = formatTime(Math.floor(seconds)) + ' elapsed'
  if (done === undefined || total === undefined || !Number.isFinite(done) || !Number.isFinite(total) ||
      done < 0 || total <= 0 || done > total) return { percent: undefined, time: since }
  const percent = Math.floor(done * 100 / total)
  if (task.buffered) return { percent, time: since }
  if (done === total) return { percent, time: 'Finishing…' }
  if (!done || seconds < .5) return { percent, time: since }
  const remaining = Math.ceil(seconds * (total - done) / done)
  return { percent, time: remaining > 86400 ? since : '~' + formatTime(remaining) + ' left' }
}
