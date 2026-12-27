import { openStore } from './files'
import { newProfile, restoreProfile, type Profile } from './model'

export type Library = { active: string; profiles: Profile[] }
const legacyKey = 'signalcrate-music-player:profiles:v1'
const resumeKey = (id: string) => 'signalcrate-music-player:resume:' + id

function normalize(data: Library | undefined): Library | undefined {
  if (!data?.profiles?.length || !data.profiles.some(p => p.id === data.active)) return undefined
  return {
    active: data.active,
    profiles: data.profiles.map(p => {
      const profile = restoreProfile(p)
      try {
        const resume = JSON.parse(localStorage.getItem(resumeKey(p.id)) || 'null')
        if (resume?.track === profile.current && Number.isFinite(resume?.position)) {
          profile.position = Math.max(0, resume.position)
        }
      } catch {
        // The last saved profile position still works without local storage.
      }
      return profile
    })
  }
}

// Keep a live connection so a user edit can start and commit its transaction
// in the same task, even if a refresh follows immediately.
let connection: IDBDatabase | undefined
async function connect() {
  const db = await openStore()
  const forget = () => { if (connection === db) connection = undefined }
  db.addEventListener('versionchange', forget)
  db.addEventListener('close', forget)
  connection = db
  return db
}

export async function readLibrary(): Promise<Library> {
  try {
    const db = connection ?? await connect()
    const saved = await new Promise<Library | undefined>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').get('library')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const library = normalize(saved)
    if (library) return library
  } catch {
    // Use the original browser storage format when IndexedDB is unavailable.
  }
  try {
    const legacy = normalize(JSON.parse(localStorage.getItem(legacyKey) || 'null'))
    if (legacy) return legacy
  } catch {
    // Storage may be disabled, or the first launch may have no saved library.
  }
  const profile = newProfile('Personal')
  return { active: profile.id, profiles: [profile] }
}

export async function saveLibrary(library: Library) {
  try {
    const db = connection ?? await connect()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite')
      tx.objectStore('profiles').put(library, 'library')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      tx.commit?.()
    })
  } catch {
    localStorage.setItem(legacyKey, JSON.stringify(library))
  }
}

// Only a tiny resume point needs to be written during playback, even for very large playlists.
export function savePosition(profile: string, track: string, position: number) {
  try {
    localStorage.setItem(resumeKey(profile), JSON.stringify({ track, position }))
  } catch {
    // The full library can still be saved in IndexedDB.
  }
}
