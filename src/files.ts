import type { Track } from './model'

export type Folder = FileSystemDirectoryHandle & {
  values(): AsyncIterableIterator<FileSystemHandle>
  queryPermission(options: { mode: 'read' }): Promise<PermissionState>
  requestPermission(options: { mode: 'read' }): Promise<PermissionState>
}

export const folderPicker = (window as Window & {
  showDirectoryPicker?: (options: { mode: 'read' }) => Promise<Folder>
}).showDirectoryPicker?.bind(window)

const supported = /\.(mp3|m4a|aac|wav|wave|flac|ogg|opus|oga|aif|aiff|webm|mp4)$/i
export function collect(files: File[], folder?: string) {
  const entries = files.filter(file => supported.test(file.name) || file.type.startsWith('audio/'))
  return entries.map(file => {
    const path = file.webkitRelativePath || file.name
    const source = folder || 'Local files'
    const id = JSON.stringify([folder || '', path, folder ? 0 : file.size, folder ? 0 : file.lastModified])
    return { track: { id, path, source, folder, title: file.name.replace(supported, '') }, file }
  })
}
export async function scan(root: Folder) {
  const tracks: Track[] = []
  const handles = new Map<string, FileSystemFileHandle>()
  async function walk(dir: Folder, relative: string) {
    for await (const item of dir.values()) {
      if (item.name.startsWith('.')) continue
      const path = relative + item.name
      if (item.kind === 'directory') {
        await walk(item as Folder, path + '/')
      } else if (supported.test(item.name)) {
        const id = JSON.stringify([root.name, path, 0, 0])
        tracks.push({ id, path, folder: root.name, source: root.name, title: item.name.replace(supported, '') })
        handles.set(id, item as FileSystemFileHandle)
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
