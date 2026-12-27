import { AudioCache, localAudio, streamResponse } from './stream-cache.js'

const sessions = new Map()
const prefix = new URL('./stream/', self.registration.scope).pathname
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('message', event => {
  const owner = event.source?.id
  const { action, token, file, limit, clear, id } = event.data
  if (!owner || !token) return
  let session = sessions.get(owner)
  if (action === 'open') {
    if (!session) {
      const client = event.source
      session = { cache: new AudioCache(limit, bytes => client.postMessage({
        action: 'cache', token: session.token, bytes
      })) }
      sessions.set(owner, session)
    }
    session.token = token
    if (clear) session.cache.clear()
    session.cache.resize(limit)
    session.file = file
    session.remote = undefined
    session.id = id
    return
  }
  if (!session || session.token !== token) return
  if (action === 'clear') session.cache.clear()
  if (action === 'resize') session.cache.resize(limit)
  if (action === 'close') {
    session.file = null
    session.remote = undefined
    if (clear) session.cache.clear()
  }
  if (action === 'dispose') {
    sessions.delete(owner)
    session.file = null
    session.remote = undefined
    session.cache.clear()
  }
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(prefix)) return
  const token = url.pathname.slice(prefix.length)
  const session = sessions.get(event.clientId)
  if (!session?.file || token !== session.token) {
    event.respondWith(new Response(null, { status: 410 }))
    return
  }
  const active = () => session.token === token && !!session.file
  if (typeof session.file !== 'string') {
    event.respondWith(streamResponse(event.request, session.file, session.cache, session.id, active))
    return
  }
  session.remote ??= localAudio(session.file, self.location.origin)
  event.respondWith(session.remote.then(file => {
    if (!active()) return new Response(null, { status: 410 })
    return streamResponse(event.request, file, session.cache, session.id + ':' + file.version, active)
  }).catch(() => new Response(null, { status: 503 })))
})
