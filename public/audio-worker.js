import { AudioCache, localAudio, streamResponse } from './stream-cache.js'
import { driveAudio } from './mounted-audio.js'

const sessions = new Map()
const recoveries = new Map()
const prefix = new URL('./stream/', self.registration.scope).pathname
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

function createSession(client, limit) {
  const session = {}
  let timer
  session.report = () => {
    clearTimeout(timer)
    timer = undefined
    if (sessions.get(client.id) !== session) return
    client.postMessage({ action: 'cache', token: session.token, ...session.cache.summary(session.track) })
  }
  // Coalesce changes during a burst of reads. Explicit controls report immediately.
  session.cache = new AudioCache(limit, () => {
    timer ??= setTimeout(session.report, 150)
  })
  return session
}

function close(session, clear) {
  session.file = null
  session.request?.abort()
  session.remote = undefined
  session.cache.abortUnused()
  if (clear) session.cache.clear()
}

// A crashed or discarded tab may not get a chance to send its dispose message.
async function prune() {
  const owners = [...sessions.keys()]
  if (owners.length < 2) return
  const live = new Set((await self.clients.matchAll({ type: 'window' })).map(client => client.id))
  for (const owner of owners) {
    const session = sessions.get(owner)
    if (session && !live.has(owner)) {
      sessions.delete(owner)
      close(session, true)
    }
  }
}

function open(client, { token, file, id, track, limit, batch, clear }) {
  let session = sessions.get(client.id)
  if (!session) {
    session = createSession(client, limit)
    sessions.set(client.id, session)
  } else close(session, clear)
  session.token = token
  session.file = file
  session.id = id
  session.track = track || id
  session.request = new AbortController()
  session.cache.hits = session.cache.reads = session.cache.retries = 0
  session.cache.resize(limit, batch)
  if (file instanceof File) session.cache.removeWhere(block => block.track === session.track && block.id !== id)
  session.report()
  return session
}

self.addEventListener('message', event => {
  const owner = event.source?.id
  const { action, token, limit, clear, track, batch } = event.data || {}
  if (!owner || !token) return
  const session = sessions.get(owner)
  const recovery = recoveries.get(owner)
  if (action === 'open' || (token === recovery?.token && ['close', 'dispose'].includes(action))) recoveries.delete(owner)
  if (action === 'open') {
    open(event.source, event.data)
    if (!session) event.waitUntil(prune())
    return
  }
  if (!session || session.token !== token) {
    // The worker may have been evicted while the browser kept its media buffer.
    if (action === 'status' || action === 'clear' || action === 'resize' || action === 'trim' || action === 'evict') {
      event.source.postMessage({ action: 'cache', token, bytes: 0 })
    }
    return
  }
  if (action === 'clear') {
    session.cache.hits = session.cache.reads = session.cache.retries = 0
    session.cache.clear()
  }
  if (action === 'trim') session.cache.removeWhere(block => block.track !== session.track)
  if (action === 'evict') session.cache.removeWhere(block => block.track === track && block.track !== session.track)
  if (action === 'resize') session.cache.resize(limit, batch)
  if (action === 'close') close(session, clear)
  if (action === 'dispose') {
    sessions.delete(owner)
    close(session, true)
  }
  session.report()
})

// Service workers can be stopped between two seeks. Ask only the owning tab for
// its still-active source. A timeout, stale token or closed tab fails closed.
function recover(owner, token) {
  const pending = recoveries.get(owner)
  if (pending?.token === token) return pending.task
  const recovery = { token }
  recoveries.set(owner, recovery)
  recovery.task = restore(owner, recovery).finally(() => {
    if (recoveries.get(owner) === recovery) recoveries.delete(owner)
  })
  return recovery.task
}

async function restore(owner, recovery) {
  const { token } = recovery
  if (!owner || !/^[a-f0-9-]{36}$/.test(token)) return
  const client = await self.clients.get(owner)
  if (!client) return
  const { port1, port2 } = new MessageChannel()
  const source = await new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), 1500)
    port1.onmessage = event => { clearTimeout(timer); resolve(event.data) }
    client.postMessage({ action: 'restore', token }, [port2])
  }).finally(() => port1.close())
  if (recoveries.get(owner) !== recovery) return
  if (source?.file && source.token === token) return open(client, source)
}

async function respond(event, token) {
  const session = sessions.get(event.clientId) || await recover(event.clientId, token)
  if (!session?.file || token !== session.token) return new Response(null, { status: 410 })
  const active = () => session.token === token && !!session.file
  if (session.file instanceof File) {
    return streamResponse(event.request, session.file, session.cache, session.id, active, session.track)
  }
  const options = {
    signal: session.request.signal,
    retrying() {
      if (active()) {
        session.cache.retries++
        session.report()
      }
    }
  }
  session.remote ??= Promise.resolve(typeof session.file === 'string'
    ? localAudio(session.file, self.location.origin, options)
    : driveAudio(session.file, options)).then(file => {
    const id = session.id + ':' + file.size + ':' + file.version
    if (active()) session.cache.removeWhere(block => block.track === session.track && block.id !== id)
    return { file, id }
  })
  const { file, id } = await session.remote
  if (!active()) return new Response(null, { status: 410 })
  return streamResponse(event.request, file, session.cache, id, active, session.track)
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(prefix)) return
  const token = url.pathname.slice(prefix.length)
  event.respondWith(respond(event, token).catch(() => new Response(null, { status: 503 })))
})
