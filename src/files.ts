import type { Progress } from './manifest.ts'
import type { Track } from './model'

export type Folder = FileSystemDirectoryHandle & {
  values(): AsyncIterableIterator<FileSystemHandle>
  queryPermission(options: { mode: 'read' }): Promise<PermissionState>
  requestPermission(options: { mode: 'read' }): Promise<PermissionState>
}

export const folderPicker = (globalThis as typeof globalThis & {
  showDirectoryPicker?: (options: { mode: 'read' }) => Promise<Folder>
}).showDirectoryPicker?.bind(globalThis)

export const supported = /\.(mp3|m4a|aac|wav|wave|flac|ogg|opus|oga|aif|aiff|webm|mp4)$/i
const collator = new Intl.Collator(undefined, { numeric: true })
export const byPath = (a: Track, b: Track) => collator.compare(a.path, b.path)
export function describe(path: string, folder?: string, file?: Pick<File, 'size' | 'lastModified'>): Track {
  const name = path.split('/').pop()!
  const id = JSON.stringify([folder || '', path, folder ? 0 : file?.size, folder ? 0 : file?.lastModified])
  return { id, path, source: folder || 'Local files', folder, title: name.replace(supported, '').replace(/_+/g, ' ') }
}

export function collect(files: File[], folder?: string, recursive = true) {
  const entries = files.filter(file => {
    if (folder && file.webkitRelativePath.split('/').some(part => part.startsWith('.') || part === '$RECYCLE.BIN')) return false
    if (!recursive && folder && file.webkitRelativePath.split('/').length > 2) return false
    return supported.test(file.name) || file.type.startsWith('audio/')
  })
  const music = entries.map(file => ({
    track: describe(file.webkitRelativePath || file.name, folder, file), file
  }))
  return folder ? music.sort((a, b) => byPath(a.track, b.track)) : music
}

export async function scan(root: Folder, recursive = true, progress?: Progress, signal?: AbortSignal) {
  const tracks: Track[] = []
  let skipped = 0
  const handles = new Map<string, FileSystemFileHandle>()
  let folders = 0, total = 1
  async function walk(dir: Folder, relative: string) {
    signal?.throwIfAborted()
    progress?.(folders, tracks.length, total, relative.slice(0, -1))
    for await (const item of dir.values()) {
      signal?.throwIfAborted()
      if (item.name.startsWith('.') || item.name === '$RECYCLE.BIN') continue
      const path = relative + item.name
      if (item.kind === 'directory') {
        if (recursive) {
          total++
          try {
            await walk(item as Folder, path + '/')
          } catch {
            signal?.throwIfAborted()
            folders++
            // A dead share or unreadable subdirectory must not erase existing tracks.
            skipped++
          }
        }
      } else if (supported.test(item.name)) {
        const track = describe(path, root.name)
        tracks.push(track)
        handles.set(track.id, item as FileSystemFileHandle)
      }
    }
    progress?.(++folders, tracks.length, total, relative.slice(0, -1))
  }
  await walk(root, root.name + '/')
  signal?.throwIfAborted()
  tracks.sort(byPath)
  return { tracks, handles, skipped }
}

// A dropped Finder folder can be readable even when a browser's folder picker is disabled.
// Only request file references. Reading the audio is deferred until playback.
export async function scanDropped(root: FileSystemDirectoryEntry, recursive = true, progress?: Progress, signal?: AbortSignal) {
  const tracks: Track[] = []
  let skipped = 0
  const handles = new Map<string, File>()
  let folders = 0, total = 1
  async function walk(dir: FileSystemDirectoryEntry, relative: string) {
    signal?.throwIfAborted()
    progress?.(folders, tracks.length, total, relative.slice(0, -1))
    const reader = dir.createReader()
    // Some browsers return only 100 entries per call.
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
      if (!batch.length) break
      for (const item of batch) {
        signal?.throwIfAborted()
        if (item.name.startsWith('.') || item.name === '$RECYCLE.BIN') continue
        const path = relative + item.name
        if (item.isDirectory && recursive) {
          total++
          try {
            await walk(item as FileSystemDirectoryEntry, path + '/')
          } catch {
            signal?.throwIfAborted()
            folders++
            skipped++
          }
        } else if (item.isFile && supported.test(item.name)) {
          const track = describe(path, root.name)
          try {
            const file = await new Promise<File>((resolve, reject) => (item as FileSystemFileEntry).file(resolve, reject))
            tracks.push(track)
            handles.set(track.id, file)
          } catch {
            skipped++
          }
        }
      }
    }
    progress?.(++folders, tracks.length, total, relative.slice(0, -1))
  }
  await walk(root, root.name + '/')
  signal?.throwIfAborted()
  tracks.sort(byPath)
  return { tracks, handles, skipped }
}

export function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('signalcrate', 2)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('folders')) request.result.createObjectStore('folders')
      if (!request.result.objectStoreNames.contains('profiles')) request.result.createObjectStore('profiles')
    }
    request.onblocked = () => reject(new Error('Another page is using the old library'))
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  })
}

export async function getFolder(profile: string, name: string): Promise<Folder | undefined> {
  const db = await openStore()
  return new Promise((resolve, reject) => {
    const request = db.transaction('folders').objectStore('folders').get([profile, name])
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    db.close()
  })
}
export async function saveFolder(profile: string, handle: Folder) {
  const db = await openStore()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('folders', 'readwrite')
    transaction.objectStore('folders').put(handle, [profile, handle.name])
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    db.close()
  })
}
