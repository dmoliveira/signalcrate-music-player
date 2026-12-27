import { byPath, describe } from './files'

export const launcherOrigin = 'http://127.0.0.1:4187'
export const isLauncher = location.origin === launcherOrigin
const launch = isLauncher && location.hash.match(/^#local=([a-f0-9-]{36})$/)
const sessionKey = 'signalcrate:connected'

export function hasLauncherSession() {
  if (!isLauncher) return false
  if (launch) return true
  try {
    return sessionStorage.getItem(sessionKey) === 'yes'
  } catch {
    return false
  }
}

export async function connectLauncher(signal: AbortSignal) {
  if (launch) return '/local/' + launch[1] + '/library'
  const response = await fetch('/connect', { method: 'POST', headers: { 'X-SignalCrate': 'connect' }, signal })
  if (!response.ok) throw new Error('Launcher unavailable')
  const { library } = await response.json() as { library: string }
  if (!/^\/local\/[a-f0-9-]{36}\/library$/.test(library)) throw new Error('Unknown launcher')
  try {
    sessionStorage.setItem(sessionKey, 'yes')
  } catch {
    // The current tab can still play the music with storage disabled.
  }
  return library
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

export async function readMountedFolder(url: string, recursive: boolean, signal: AbortSignal) {
  const response = await fetch(url + '?recursive=' + recursive, { signal })
  if (!response.ok) throw new Error('Folder unavailable')
  const { folder, items, skipped } = await response.json() as {
    folder: string; items: { name: string; url: string }[]; skipped: number
  }
  const handles = new Map<string, string>()
  const tracks = items.map(item => {
    const track = describe(folder + '/' + item.name, folder)
    handles.set(track.id, item.url)
    return track
  })
  tracks.sort(byPath)
  return { folder, tracks, handles, skipped }
}
