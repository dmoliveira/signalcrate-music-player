import type { Track } from './model'

export type Folder = FileSystemDirectoryHandle & {
  values(): AsyncIterableIterator<FileSystemHandle>
  queryPermission(options: { mode: 'read' }): Promise<PermissionState>
  requestPermission(options: { mode: 'read' }): Promise<PermissionState>
}

export const folderPicker = (globalThis as typeof globalThis & {
  showDirectoryPicker?: (options: { mode: 'read' }) => Promise<Folder>
}).showDirectoryPicker?.bind(globalThis)

const supported = /\.(mp3|m4a|aac|wav|wave|flac|ogg|opus|oga|aif|aiff|webm|mp4)$/i
export function describe(path: string, folder?: string, file?: File): Track {
  const name = path.split('/').pop()!
  const id = JSON.stringify([folder || '', path, folder ? 0 : file?.size, folder ? 0 : file?.lastModified])
  return { id, path, source: folder || 'Local files', folder, title: name.replace(supported, '') }
}

export function collect(files: File[], folder?: string, recursive = true) {
  const entries = files.filter(file => {
    if (!recursive && folder && file.webkitRelativePath.split('/').length > 2) return false
    return supported.test(file.name) || file.type.startsWith('audio/')
  })
  return entries.map(file => ({
    track: describe(file.webkitRelativePath || file.name, folder, file), file
  }))
}

export async function scan(root: Folder, recursive = true) {
  const tracks: Track[] = []
  const handles = new Map<string, FileSystemFileHandle>()
  async function walk(dir: Folder, relative: string) {
    for await (const item of dir.values()) {
      if (item.name.startsWith('.')) continue
      const path = relative + item.name
      if (item.kind === 'directory') {
        if (recursive) await walk(item as Folder, path + '/')
      } else if (supported.test(item.name)) {
        const track = describe(path, root.name)
        tracks.push(track)
        handles.set(track.id, item as FileSystemFileHandle)
      }
    }
  }
  await walk(root, root.name + '/')
  tracks.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }))
  return { tracks, handles }
}

// A dropped Finder folder can be readable even when a browser's folder picker is disabled.
// Only request file references. Reading the audio is deferred until playback.
export async function scanDropped(root: FileSystemDirectoryEntry, recursive = true) {
  const tracks: Track[] = []
  const handles = new Map<string, File>()
  async function walk(dir: FileSystemDirectoryEntry, relative: string) {
    const reader = dir.createReader()
    // Some browsers return only 100 entries per call.
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
      if (!batch.length) break
      for (const item of batch) {
        if (item.name.startsWith('.')) continue
        const path = relative + item.name
        if (item.isDirectory && recursive) {
          await walk(item as FileSystemDirectoryEntry, path + '/')
        } else if (item.isFile && supported.test(item.name)) {
          const track = describe(path, root.name)
          const file = await new Promise<File>((resolve, reject) => (item as FileSystemFileEntry).file(resolve, reject))
          tracks.push(track)
          handles.set(track.id, file)
        }
      }
    }
  }
  await walk(root, root.name + '/')
  tracks.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }))
  return { tracks, handles }
}

function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('signalcrate', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('folders')
    request.onsuccess = () => resolve(request.result)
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
