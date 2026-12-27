import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { readdir, realpath, stat } from 'node:fs/promises'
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
  '.webp': 'image/webp', '.png': 'image/png',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.wave': 'audio/wav', '.m4a': 'audio/mp4',
  '.aac': 'audio/aac', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg',
  '.opus': 'audio/ogg', '.aif': 'audio/aiff', '.aiff': 'audio/aiff', '.webm': 'audio/webm', '.mp4': 'audio/mp4'
}
const music = new Map()
const assets = new Map()

async function walk(root, directory, visit) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) await walk(root, path, visit)
    else if (entry.isFile()) visit(path, relative(root, path).split(sep).join('/'))
  }
}
async function stream(req, res, path) {
  const { size } = await stat(path)
  const range = byteRange(req.headers.range, size)
  res.setHeader('Accept-Ranges', 'bytes')
  if (!range) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
    return
  }
  const { start, end } = range
  const headers = { 'Content-Length': end - start, 'Content-Type': mime[extname(path).toLowerCase()] }
  if (req.headers.range) headers['Content-Range'] = 'bytes ' + start + '-' + (end - 1) + '/' + size
  res.writeHead(req.headers.range ? 206 : 200, headers)
  if (req.method === 'HEAD' || end === start) return res.end()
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
  if (req.headers.host !== host + ':' + port || (req.headers.origin && req.headers.origin !== origin)
    || req.headers['sec-fetch-site'] === 'cross-site' || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(403).end()
    return
  }
  const url = new URL(req.url, origin)
  if (url.pathname === prefix + 'library') {
    const items = []
    for (const [id, file] of music) {
      if (url.searchParams.get('recursive') === 'false' && file.name.includes('/')) continue
      items.push({ name: file.name, url: prefix + id })
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ folder, items }))
    return
  }
  if (url.pathname.startsWith(prefix)) {
    const item = music.get(url.pathname.slice(prefix.length))
    if (item && await realpath(item.path) === item.path) return stream(req, res, item.path)
  }
  const asset = assets.get(url.pathname === '/' ? '/index.html' : url.pathname)
  if (asset) return stream(req, res, asset)
  res.writeHead(404).end()
}

const selected = process.argv[2]
if (!selected) {
  console.error('Choose a mounted music folder. Example: node local.mjs "/Volumes/Music/Albums"')
  process.exit(1)
}
const root = await realpath(selected)
const folder = basename(root)
await walk(site, site, (path, name) => {
  if (mime[extname(name)]) assets.set('/' + name, path)
})
await walk(root, root, (path, name) => {
  const ext = extname(name).toLowerCase()
  if (mime[ext]?.startsWith('audio/')) music.set(randomUUID(), { name, path })
})
if (!music.size) {
  console.error('No supported music files found in the selected folder.')
  process.exit(1)
}
const server = createServer((req, res) => {
  serve(req, res).catch(() => {
    if (res.headersSent) res.destroy()
    else res.writeHead(503).end()
  })
})
server.listen(port, host, () => {
  console.log('SignalCrate · ' + music.size + ' tracks · ' + folder)
  console.log(origin + '/#local=' + token)
  console.log('Keep this window open while listening. Press Control-C to stop.')
})
