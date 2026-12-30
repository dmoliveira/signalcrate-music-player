import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { basename, extname, join, relative, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { byteRange } from './dist/stream-cache.js'

const host = '127.0.0.1'
const port = 4187
const origin = 'http://' + host + ':' + port
const token = randomUUID()
const prefix = '/local/' + token + '/'
const site = fileURLToPath(new URL('./dist/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.wave': 'audio/wav', '.m4a': 'audio/mp4',
  '.aac': 'audio/aac', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg',
  '.opus': 'audio/ogg', '.aif': 'audio/aiff', '.aiff': 'audio/aiff', '.webm': 'audio/webm', '.mp4': 'audio/mp4'
}
const libraries = new Map()
let choosing = false
async function registerFolder(selected) {
  const root = await realpath(selected)
  const folder = basename(root)
  for (const [url, entry] of libraries) {
    if (entry.root === root) return url
    if (entry.folder === folder) throw new Error('Duplicate folder name')
  }
  if (!folder || !(await stat(root)).isDirectory()) throw new Error('Invalid folder')
  const url = prefix + 'library' + (libraries.size ? '/' + randomUUID() : '')
  libraries.set(url, { root, folder, music: new Map(), scans: Promise.resolve() })
  return url
}
const assets = new Map()

// Read at most four directories at a time, even on a deeply nested share.
async function walk(root, visit, { recursive = true, progress, signal, onSkip } = {}) {
  const directories = [root]
  let completed = 0
  for (let i = 0; i < directories.length;) {
    signal?.throwIfAborted()
    const batch = directories.slice(i, i + 4)
    i += batch.length
    await Promise.all(batch.map(async directory => {
      let entries
      try {
        entries = await readdir(directory, { withFileTypes: true })
      } catch (error) {
        if (directory === root || !onSkip) throw error
        onSkip()
        progress?.(++completed, directories.length, relative(root, directory))
        return
      }
      signal?.throwIfAborted()
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === '$RECYCLE.BIN' || entry.isSymbolicLink()) continue
        const path = join(directory, entry.name)
        if (entry.isDirectory() && recursive) directories.push(path)
        else if (entry.isFile()) visit(path, relative(root, path).split(sep).join('/'))
      }
      progress?.(++completed, directories.length, relative(root, directories[i] ?? directory))
    }))
  }
}

// Only this launcher's most recent complete index is eligible for reuse.
// It contains opaque stream URLs and relative names, never audio bytes.
async function scanLibrary(entry, recursive, resume, signal, progress) {
  signal.throwIfAborted()
  const { root, folder, music, snapshot } = entry
  // Root timestamps catch top-level edits. A short lifetime also bounds
  // staleness when an SMB server leaves the parent timestamp unchanged.
  const before = await stat(root)
  if (!before.isDirectory() || await realpath(root) !== root) throw new Error('Folder unavailable')
  signal.throwIfAborted()
  if (resume && snapshot && (snapshot.recursive || !recursive) && entry.modified === before.mtimeMs &&
    Date.now() - snapshot.scannedAt < 120000) {
    // A preview of the root must not replace a complete index for another tab.
    const items = recursive ? snapshot.items : snapshot.items.filter(item => !item.name.includes('/'))
    return { ...snapshot, items, recursive, reused: true }
  }
  const previous = new Map([...music].map(([id, file]) => [file.path, id]))
  const found = new Map()
  let skipped = 0
  await walk(root, (path, name) => {
    if (!mime[extname(name).toLowerCase()]?.startsWith('audio/')) return
    found.set(previous.get(path) || randomUUID(), { name, path })
  }, { recursive, signal, progress: (folders, total, next) => progress(folders, found.size, total, next ? folder + '/' + next.split(sep).join('/') : folder), onSkip: () => { skipped++ } })
  signal.throwIfAborted()
  const items = [...found].map(([id, file]) => ({ name: file.name, url: prefix + id }))
  // Keep existing URLs usable during a shallow or incomplete scan.
  for (const [id, file] of music) {
    if (skipped || (!recursive && file.name.includes('/'))) found.set(id, file)
  }
  entry.music = found
  const result = { folder, items, skipped, recursive, scannedAt: Date.now() }
  entry.modified = before.mtimeMs
  entry.snapshot = !skipped && items.length ? result : undefined
  return result
}

function sendHeaders(req, res, size, type) {
  const range = byteRange(req.headers.range, size)
  res.setHeader('Accept-Ranges', 'bytes')
  if (!range) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
    return
  }
  const { start, end } = range
  const headers = { 'Content-Length': end - start, 'Content-Type': type }
  if (req.headers.range) headers['Content-Range'] = 'bytes ' + start + '-' + (end - 1) + '/' + size
  res.writeHead(req.headers.range ? 206 : 200, headers)
  if (req.method === 'HEAD' || end === start) {
    res.end()
    return
  }
  return range
}

async function stream(req, res, path) {
  const { size, mtime, mtimeMs } = await stat(path)
  if (res.destroyed || res.writableEnded) return
  // Last-Modified is rounded to seconds. Distinguish rapid replacements of a song.
  res.setHeader('ETag', '"' + size + '-' + Math.round(mtimeMs * 1000) + '"')
  res.setHeader('Last-Modified', mtime.toUTCString())
  const range = sendHeaders(req, res, size, mime[extname(path).toLowerCase()])
  if (!range) return
  const { start, end } = range
  const source = createReadStream(path, { start, end: end - 1, highWaterMark: 128 * 1024 })
  source.on('error', () => res.destroy())
  res.on('close', () => source.destroy())
  source.pipe(res)
}

async function serve(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  const url = new URL(req.url, origin)
  // An explicit link from the public player may open the local UI, but only
  // that UI can request a session for the folder selected at launch.
  const navigation = url.pathname === '/' && req.method === 'GET' &&
    req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document'
  if (req.headers.host !== host + ':' + port || (req.headers.origin && req.headers.origin !== origin)
    || (req.headers['sec-fetch-site'] === 'cross-site' && !navigation)) {
    res.writeHead(403).end()
    return
  }
  const localAction = req.method === 'POST' && req.headers['sec-fetch-site'] === 'same-origin'
  if (localAction && url.pathname === '/connect' && req.headers['x-signalcrate'] === 'connect') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      library: prefix + 'library', libraries: [...libraries.keys()],
      folders: [...libraries.values()].map(entry => entry.folder), initialCount
    }))
    return
  }
  if (localAction && url.pathname === prefix + 'choose' && req.headers['x-signalcrate'] === 'choose' && process.platform === 'darwin') {
    if (choosing) return res.writeHead(409).end()
    choosing = true
    const abort = new AbortController()
    res.once('close', () => abort.abort())
    try {
      const { stdout } = await promisify(execFile)('/usr/bin/osascript', [
        '-e', 'POSIX path of (choose folder with prompt "Add a mounted music folder to SignalCrate")'
      ], { signal: abort.signal })
      const library = await registerFolder(stdout.replace(/\n$/, ''))
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ library }))
    } catch (error) {
      if (!res.destroyed) res.writeHead(error.stderr?.includes('-128') ? 204 : 422).end()
    } finally {
      choosing = false
    }
    return
  }
  if (localAction && url.pathname === prefix + 'stop' && req.headers['x-signalcrate'] === 'stop') {
    res.writeHead(204).end()
    server.close()
    return
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(403).end()
    return
  }
  if (url.pathname.startsWith(prefix)) {
    // A disconnected mount can leave an OS read pending long after a client
    // has gone away. Bound the idle response, including native playback.
    res.setTimeout(libraries.has(url.pathname) ? 180000 : 35000, () => {
      if (res.headersSent) res.destroy()
      else if (!res.destroyed) res.writeHead(503).end()
    })
  }
  if (libraries.has(url.pathname)) {
    // Only the player opts into progress records. Other callers still get one JSON document.
    const streaming = req.method === 'GET' && req.headers.accept === 'application/x-ndjson'
    const controller = new AbortController()
    res.once('close', () => controller.abort())
    let last = 0
    function progress(folders, tracks, total, path) {
      if (!streaming || res.destroyed || res.writableNeedDrain || Date.now() - last < 400) return
      last = Date.now()
      if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      res.write(JSON.stringify({ folders, tracks, total, path }) + '\n')
    }
    // A slow or disconnected volume must not serialize scans of other shares.
    const entry = libraries.get(url.pathname)
    const scan = entry.scans.then(() => scanLibrary(entry, url.searchParams.get('recursive') !== 'false',
      url.searchParams.get('resume') === 'true', controller.signal, progress))
    entry.scans = scan.catch(() => {})
    const library = await scan
    if (res.destroyed || res.writableEnded) return
    if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(library) + '\n')
    return
  }
  if (url.pathname.startsWith(prefix)) {
    const id = url.pathname.slice(prefix.length)
    let item
    for (const entry of libraries.values()) {
      item = entry.music.get(id)
      if (item) break
    }
    if (item && await realpath(item.path) === item.path && !res.destroyed && !res.writableEnded) {
      return stream(req, res, item.path)
    }
    if (res.destroyed || res.writableEnded) return
  }
  if (url.pathname === '/') res.setHeader('X-SignalCrate-Launcher', 'ready')
  const asset = assets.get(url.pathname === '/' ? '/index.html' : url.pathname)
  if (asset) {
    const range = sendHeaders(req, res, asset.bytes.length, asset.type)
    if (range) res.end(asset.bytes.subarray(range.start, range.end))
    return
  }
  res.writeHead(404).end()
}

const selected = process.argv[2]
if (!selected) {
  console.error('Choose a mounted music folder. Example: node local.mjs "/Volumes/Music/Albums"')
  process.exit(1)
}
const root = await realpath(selected)
const folder = basename(root)
await registerFolder(root)
for (const path of process.argv.slice(3)) {
  try {
    await registerFolder(path)
  } catch {
    console.warn('An additional folder is missing or has a duplicate name. Reconnect it from Add music.')
  }
}
const initialCount = libraries.size
// Load only the packaged interface before serving requests. A stalled SMB
// read can occupy every filesystem worker. Opening the player or Radio must
// not depend on a free worker. Music still goes through the range reader.
const bundle = []
await walk(site, (path, name) => {
  const type = mime[extname(name)]
  if (type && !type.startsWith('audio/')) bundle.push({ name, path, type })
})
for (const { name, path, type } of bundle) {
  assets.set('/' + name, { bytes: await readFile(path), type })
}
if (!(await stat(root)).isDirectory()) {
  console.error('Choose a mounted music folder.')
  process.exit(1)
}
const server = createServer((req, res) => {
  serve(req, res).catch(() => {
    if (res.destroyed || res.writableEnded) return
    if (res.headersSent) res.destroy()
    else res.writeHead(503).end()
  })
})
server.listen(port, host, () => {
  console.log('SignalCrate · ' + folder)
  console.log(origin + '/#local=' + token)
  console.log('Keep this window open while listening. Press Control-C to stop.')
})
