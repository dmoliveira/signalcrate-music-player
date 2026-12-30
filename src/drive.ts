import { byPath, describe, supported } from './files.ts'
import type { DriveFolder, Profile, Track } from './model.ts'
import type { Progress } from './manifest.ts'
import type { DriveAudio } from './stream'

export const driveScope = 'https://www.googleapis.com/auth/drive.readonly'
export const folderMime = 'application/vnd.google-apps.folder'
const api = 'https://www.googleapis.com/drive/v3/'
const idPattern = /^[a-zA-Z0-9_-]{1,256}$/
const fields = 'id,name,mimeType,driveId,resourceKey,size,version,capabilities(canDownload)'
const audioTypes: Record<string, string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', wave: 'audio/wav', aac: 'audio/aac', flac: 'audio/flac',
  ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', mp4: 'audio/mp4',
  aif: 'audio/aiff', aiff: 'audio/aiff', webm: 'audio/webm'
}

export type DriveSession = { accessToken: string; expiresAt: number }
export type DriveItem = {
  id: string; name: string; mimeType: string; driveId?: string; resourceKey?: string
  size?: string; version?: string; capabilities?: { canDownload?: boolean }
}
export type DriveLocation = DriveItem | { id: 'shared' | 'drives'; name: string }
export type DrivePreview = {
  drive: DriveFolder; folder: string; tracks: Track[]; handles: Map<string, DriveAudio>
  skipped: number; scannedAt: number
}

export class DriveError extends Error {
  readonly expired: boolean
  constructor(message: string, expired = false) {
    super(message)
    this.expired = expired
  }
}

export function parseFolderLink(value: string) {
  let url: URL
  try { url = new URL(value.trim()) } catch { return }
  if (url.origin !== 'https://drive.google.com') return
  const id = url.pathname.match(/^\/(?:drive\/(?:u\/\d+\/)?)?folders\/([\w-]+)\/?$/)?.[1]
    || (url.pathname === '/open' ? url.searchParams.get('id') : undefined)
  const key = url.searchParams.get('resourcekey') || undefined
  if (!id || !idPattern.test(id) || key && !idPattern.test(key)) return
  return { id, resourceKey: key }
}

async function get<T>(session: DriveSession, path: string, params: Record<string, string>, signal: AbortSignal,
  resource?: Pick<DriveItem, 'id' | 'resourceKey'>): Promise<T> {
  signal.throwIfAborted()
  if (Date.now() >= session.expiresAt) throw new DriveError('Google Drive access expired. Reconnect to continue.', true)
  const headers: Record<string, string> = { Authorization: 'Bearer ' + session.accessToken }
  if (resource?.resourceKey) {
    if (!idPattern.test(resource.resourceKey)) throw new DriveError('Invalid folder key.')
    headers['X-Goog-Drive-Resource-Keys'] = resource.id + '/' + resource.resourceKey
  }
  const url = new URL(path, api)
  url.search = new URLSearchParams(params).toString()
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]), headers, cache: 'no-store',
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
    })
    if (response.ok) {
      const result = await response.json()
      signal.throwIfAborted()
      return result
    }
    await response.body?.cancel()
    if (response.status === 401) throw new DriveError('Google Drive access expired. Reconnect to continue.', true)
    if (response.status === 403 || response.status === 404) throw new DriveError('Check your Google account and access to this folder.')
    if (attempt >= 2 || response.status < 500 && response.status !== 429) {
      throw new DriveError('Google Drive is unavailable. Try again shortly.')
    }
    await new Promise(resolve => setTimeout(resolve, 400 * 2 ** attempt))
    signal.throwIfAborted()
  }
}

export async function getDriveFolder(session: DriveSession, folder: Pick<DriveItem, 'id' | 'resourceKey'>, signal: AbortSignal) {
  if (!idPattern.test(folder.id)) throw new DriveError('Invalid folder ID.')
  const item = await get<DriveItem & { trashed?: boolean }>(session, 'files/' + folder.id,
    { fields: fields + ',trashed', supportsAllDrives: 'true' }, signal, folder)
  if (item.trashed || item.mimeType !== folderMime || !idPattern.test(item.id) ||
      (folder.id !== 'root' && folder.id !== item.id)) throw new DriveError('Choose a Google Drive folder.')
  return { ...item, resourceKey: item.resourceKey || folder.resourceKey }
}

type Page = { nextPageToken?: string; files?: DriveItem[]; drives?: DriveItem[]; incompleteSearch?: boolean }
export async function listDrive(session: DriveSession, parent: DriveLocation, signal: AbortSignal, foldersOnly = false) {
  const drives = parent.id === 'drives'
  const shared = parent.id === 'shared'
  const driveId = 'driveId' in parent ? parent.driveId : undefined
  if (!idPattern.test(parent.id) || (driveId && !idPattern.test(driveId))) throw new DriveError('Invalid folder ID.')
  const query = [shared ? 'sharedWithMe' : "'" + parent.id + "' in parents", 'trashed = false']
  if (foldersOnly) query.push("mimeType = '" + folderMime + "'")
  const params: Record<string, string> = drives ? { fields: 'nextPageToken,drives(id,name)', pageSize: '100' } : {
    fields: 'nextPageToken,incompleteSearch,files(' + (foldersOnly ? 'id,name,mimeType,driveId,resourceKey' : fields) + ')',
    q: query.join(' and '), pageSize: '100', orderBy: 'folder,name_natural',
    supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
    corpora: driveId ? 'drive' : 'user'
  }
  if (driveId) params.driveId = driveId
  const items: DriveItem[] = []
  const known = new Set<string>()
  const seen = new Set<string>()
  do {
    const result = await get<Page>(session, drives ? 'drives' : 'files', params, signal, parent)
    const rows = drives ? result.drives : result.files
    if (!Array.isArray(rows) || result.incompleteSearch) throw new DriveError('Drive returned an incomplete list. Try again.')
    for (const item of rows) {
      if (!idPattern.test(item.id) || typeof item.name !== 'string') throw new DriveError('Invalid Drive listing.')
      if (known.has(item.id)) continue
      known.add(item.id)
      if (drives) items.push({ ...item, driveId: item.id, mimeType: folderMime })
      else if (!foldersOnly || item.mimeType === folderMime) items.push(item)
    }
    if (!result.nextPageToken) break
    if (seen.has(result.nextPageToken)) throw new DriveError('Drive repeated a page. Try again.')
    seen.add(result.nextPageToken)
    params.pageToken = result.nextPageToken
  } while (true)
  return items
}

function safeName(name: string) {
  const clean = name.replace(/[\/\\\0\r\n]/g, '∕').trim()
  return clean && clean !== '.' && clean !== '..' ? clean : 'Untitled'
}

// Drive allows multiple items with the same display name, including folders.
// Keep paths distinct for browsing and use the file ID for playlist identity.
function uniquePath(name: string, used: Set<string>, folder: boolean) {
  const clean = safeName(name)
  const end = !folder && supported.test(clean) ? clean.lastIndexOf('.') : clean.length
  let candidate = clean
  for (let n = 2; used.has(candidate); n++) candidate = clean.slice(0, end) + ' (' + n + ')' + clean.slice(end)
  used.add(candidate)
  return candidate
}

export function driveRoot(profile: Profile, item: DriveItem): DriveFolder {
  const saved = profile.driveFolders?.find(root => root.id === item.id)
  if (saved) return saved
  return { id: item.id, folder: uniquePath('Drive · ' + item.name, new Set(profile.folders), true) }
}

export async function scanDrive(session: DriveSession, root: DriveItem, drive: DriveFolder, recursive: boolean,
  signal: AbortSignal, progress: Progress): Promise<DrivePreview> {
  const tracks: Track[] = []
  const handles = new Map<string, DriveAudio>()
  const visited = new Set([root.id])
  const pending = [{ item: root, path: drive.folder }]
  let skipped = 0
  for (let i = 0; i < pending.length; i++) {
    signal.throwIfAborted()
    const { item, path } = pending[i]
    progress(i, tracks.length, pending.length, path)
    let entries: DriveItem[]
    try {
      entries = await listDrive(session, item, signal)
    } catch (err) {
      if (signal.aborted || !i || err instanceof DriveError && err.expired) throw err
      skipped++
      continue
    }
    const names = new Set<string>()
    entries.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    for (const entry of entries) {
      if (entry.mimeType === folderMime) {
        if (!recursive || visited.has(entry.id)) continue
        visited.add(entry.id)
        pending.push({ item: entry, path: path + '/' + uniquePath(entry.name, names, true) })
        continue
      }
      if (entry.mimeType?.startsWith('application/vnd.google-apps.') || !supported.test(entry.name)) continue
      const size = Number(entry.size)
      if (!Number.isSafeInteger(size) || size <= 0 || !entry.version || entry.capabilities?.canDownload === false) {
        skipped++
        continue
      }
      const id = JSON.stringify(['drive', drive.id, entry.id])
      if (handles.has(id)) continue
      const track = describe(path + '/' + uniquePath(entry.name, names, false), drive.folder)
      tracks.push({ ...track, id, driveFile: entry.id })
      const extension = entry.name.split('.').at(-1)!.toLowerCase()
      handles.set(id, {
        kind: 'drive', id: entry.id, size, type: entry.mimeType?.startsWith('audio/') ? entry.mimeType : audioTypes[extension],
        version: entry.version, accessToken: session.accessToken, resourceKey: entry.resourceKey
      })
    }
    progress(i + 1, tracks.length, pending.length, pending[i + 1]?.path ?? path)
  }
  signal.throwIfAborted()
  tracks.sort(byPath)
  return { drive, folder: drive.folder, tracks, handles, skipped, scannedAt: Date.now() }
}
