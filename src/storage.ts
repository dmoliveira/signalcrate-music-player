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

const recoveryKey = 'signalcrate-music-player:recovery:v1'
const writer = crypto.randomUUID()
let generation = 0
let revision: string | undefined
let recovery: string | null = null
let loaded: Library | undefined
let conflict = false
let pending: Library | undefined

export class LibraryConflict extends Error {}

type StoredLibrary = Library & { revision?: string }
type Draft = { library: Library; base?: string; writer: string }

// A reload can interrupt the asynchronous revision check. Commit a separate
// draft in the same task as pagehide. A stale tab never replaces the library.
window.addEventListener('pagehide', () => {
  if (!pending || !connection || conflict) return
  try {
    const tx = connection.transaction('profiles', 'readwrite')
    tx.objectStore('profiles').put({ library: pending, base: revision, writer }, 'draft')
    tx.commit?.()
  } catch {
    // The primary transaction or recovery copy may already have completed.
  }
})

function readRecovery() {
  try { return localStorage.getItem(recoveryKey) }
  catch { return null }
}

export async function readLibrary(): Promise<Library> {
  recovery = readRecovery()
  try {
    const db = connection ?? await connect()
    const tx = db.transaction('profiles')
    const store = tx.objectStore('profiles')
    const library = store.get('library')
    const draft = store.get('draft')
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const saved = library.result as StoredLibrary | undefined
    loaded = normalize(saved)
    revision = saved?.revision
    const interrupted = draft.result as Draft | undefined
    if (interrupted && (interrupted.base === revision || revision?.startsWith(interrupted.writer + ':'))) {
      const recovered = normalize(interrupted.library)
      if (recovered) return recovered
    }
  } catch {
    // A blocked IndexedDB connection may still have a recovery copy.
  }
  if (recovery) {
    try {
      const saved = JSON.parse(recovery) as StoredLibrary
      if (!loaded || saved.revision === revision) {
        const recovered = normalize(saved)
        if (recovered) {
          revision = saved.revision
          return recovered
        }
      }
    } catch {
      // A partial recovery record must not hide a valid primary library.
    }
  }
  if (loaded) return loaded
  try {
    const legacy = normalize(JSON.parse(localStorage.getItem(legacyKey) || 'null'))
    if (legacy) return legacy
  } catch {
    // Storage may be disabled, or the first launch may have no saved library.
  }
  const profile = newProfile('Personal')
  return { active: profile.id, profiles: [profile] }
}

// Compare a small revision key inside the write transaction. Reading a large
// library a second time for every volume or playlist edit would be expensive.
export async function saveLibrary(library: Library) {
  if (conflict) throw new LibraryConflict()
  if (library === loaded) return
  pending = library
  const sequence = ++generation
  const next = writer + ':' + sequence
  try {
    const db = connection ?? await connect()
    // If the database had to be reopened, a newer edit may already be queued.
    if (generation !== sequence) return
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite')
      const store = tx.objectStore('profiles')
      const request = store.get('revision')
      request.onsuccess = () => {
        const saved = request.result
        if ((saved !== revision && !String(saved).startsWith(writer + ':')) || readRecovery() !== recovery) {
          conflict = true
          tx.abort()
          return
        }
        store.put({ ...library, revision: next }, 'library')
        store.put(next, 'revision')
        store.delete('draft')
        tx.commit?.()
      }
      tx.oncomplete = () => {
        revision = next
        loaded = library
        if (recovery && readRecovery() === recovery) {
          try { localStorage.removeItem(recoveryKey); recovery = null } catch { /* New revision wins. */ }
        }
        resolve()
      }
      tx.onabort = () => reject(tx.error)
    })
  } catch {
    if (conflict || readRecovery() !== recovery) {
      conflict = true
      throw new LibraryConflict()
    }
    if (generation !== sequence) return
    // Keep the base revision. On the next launch this copy wins over that
    // exact database version, and is retired after a successful transaction.
    const saved = JSON.stringify({ ...library, revision })
    localStorage.setItem(recoveryKey, saved)
    recovery = saved
  } finally {
    if (generation === sequence) pending = undefined
  }
}

// Only a tiny resume point needs to be written during playback, even for very large playlists.
export function savePosition(profile: string, track: string, position: number) {
  if (conflict) return
  try {
    localStorage.setItem(resumeKey(profile), JSON.stringify({ track, position }))
  } catch {
    // The full library can still be saved in IndexedDB.
  }
}
