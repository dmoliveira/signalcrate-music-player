import { byPath, describe } from './files'
import { readManifest, type Progress } from './manifest'

export const launcherOrigin = 'http://127.0.0.1:4187'
export const isLauncher = location.origin === launcherOrigin
const launching = () => isLauncher && /^#local=[a-f0-9-]{36}$/.test(location.hash)
const sessionKey = 'signalcrate:connected'

export function hasLauncherSession() {
  if (!isLauncher) return false
  if (launching()) return true
  try {
    return sessionStorage.getItem(sessionKey) === 'yes'
  } catch {
    return false
  }
}

export async function connectLauncher(signal: AbortSignal, remember = true) {
  const response = await fetch('/connect', { method: 'POST', headers: { 'X-SignalCrate': 'connect' }, signal })
  if (!response.ok) throw new Error('Launcher unavailable')
  const { library, libraries, folders, initialCount = 1 } = await response.json() as {
    library: string; libraries: string[]; folders: string[]; initialCount?: number
  }
  if (!/^\/local\/[a-f0-9-]{36}\/library$/.test(library) || !Array.isArray(libraries) ||
    !Array.isArray(folders) || folders.length !== libraries.length || libraries[0] !== library ||
    libraries.some(url => url !== library && !url.startsWith(library + '/'))) throw new Error('Unknown launcher')
  const initial = launching() && location.hash.slice(7) === library.split('/')[2]
  if (remember) rememberLauncher()
  return { library, libraries, folders, initial: initial ? initialCount : 0 }
}

export function rememberLauncher() {
  if (launching()) history.replaceState(history.state, '', location.pathname + location.search)
  try {
    sessionStorage.setItem(sessionKey, 'yes')
  } catch {
    // The current tab can still play the music with storage disabled.
  }
}

export async function chooseMountedFolder(library: string, signal: AbortSignal) {
  const response = await fetch(library.replace(/library$/, 'choose'), {
    method: 'POST', headers: { 'X-SignalCrate': 'choose' }, signal
  })
  if (response.status === 204) return
  if (!response.ok) throw new Error('Folder unavailable')
  return (await response.json()).library as string
}

export async function stopLauncher(library: string) {
  const response = await fetch(library.replace(/library$/, 'stop'), {
    method: 'POST', headers: { 'X-SignalCrate': 'stop' }
  })
  if (!response.ok) throw new Error('Cannot stop launcher')
  try {
    sessionStorage.removeItem(sessionKey)
  } catch {
    // The launcher is stopped even if storage is disabled.
  }
}

export async function readMountedFolder(url: string, recursive: boolean, signal: AbortSignal, resume: boolean, progress: Progress) {
  const response = await fetch(url + '?recursive=' + recursive + '&resume=' + resume, {
    signal, headers: { Accept: 'application/x-ndjson' }
  })
  if (!response.ok) throw new Error('Folder unavailable')
  const { folder, items, skipped, scannedAt, reused } = await readManifest(response, progress)
  signal.throwIfAborted()
  const handles = new Map<string, string>()
  const tracks = items.map(item => {
    const track = describe(folder + '/' + item.name, folder)
    handles.set(track.id, item.url)
    return track
  })
  tracks.sort(byPath)
  return { folder, tracks, handles, skipped, scannedAt, reused }
}
