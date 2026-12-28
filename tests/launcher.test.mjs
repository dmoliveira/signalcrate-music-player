// Exercise an isolated launcher copy. The user's launcher and music stay untouched.
import assert from 'node:assert/strict'
import { execFileSync, fork } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdir, mkdtemp, open, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import test from 'node:test'

test('the launcher serves the bundled player while every disk worker is blocked', {
  skip: process.platform === 'win32', timeout: 45000
}, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'signalcrate-test-'))
  let worker
  t.after(async () => {
    if (worker && worker.exitCode === null && worker.signalCode === null) {
      const exit = once(worker, 'exit')
      worker.kill()
      await exit
    }
    await rm(dir, { recursive: true, force: true })
  })
  const site = join(dir, 'dist')
  const music = join(dir, 'music')
  const extra = join(dir, 'extra')
  await mkdir(join(extra, 'album'), { recursive: true })
  await writeFile(join(extra, 'album', 'song.flac'), 'fLaC')
  await mkdir(site)
  await mkdir(music)
  await writeFile(join(site, 'index.html'), '<title>SignalCrate</title>')
  await writeFile(join(site, 'jackets.webp'), 'abcdefghij')
  await writeFile(join(site, 'example.mp3'), 'not an interface asset')
  await writeFile(join(music, 'signal.mp3'), '0123456789')
  for (const name of ['stream-cache.js', 'mounted-audio.js']) {
    await copyFile(new URL('../public/' + name, import.meta.url), join(site, name))
  }

  // Pick a free loopback port without changing the production launcher's origin.
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  const source = await readFile(new URL('../local.mjs', import.meta.url), 'utf8')
  const launcher = source.replace('const port = 4187', 'const port = ' + port)
  assert.notEqual(launcher, source)
  await writeFile(join(dir, 'local.mjs'), launcher)

  // A read-only open of a FIFO waits for a writer. The launcher has one
  // libuv filesystem worker, so normal asynchronous file reads must wait.
  const fifo = join(dir, 'gate')
  execFileSync('mkfifo', [fifo])
  await writeFile(join(dir, 'fixture.mjs'), `
    import { open } from 'node:fs/promises'
    import './local.mjs'
    process.once('message', () => {
      open('gate', 'r').then(file => file.close())
      process.send('queued')
    })
  `)
  worker = fork(join(dir, 'fixture.mjs'), [music, extra], {
    cwd: dir, silent: true, execArgv: [], env: { ...process.env, UV_THREADPOOL_SIZE: '1' }
  })
  const lines = createInterface(worker.stdout)
  const origin = 'http://127.0.0.1:' + port
  const url = await new Promise((resolve, reject) => {
    let diagnostic = ''
    worker.stderr.on('data', bytes => { diagnostic += bytes })
    worker.once('error', reject)
    worker.once('exit', () => reject(new Error('Test launcher exited early. ' + diagnostic)))
    lines.on('line', line => { if (line.startsWith(origin + '/#local=')) resolve(new URL(line)) })
  })
  const request = (path, init) => fetch(origin + path, { signal: AbortSignal.timeout(8000), ...init })
  const manifest = await request('/local/' + url.hash.slice(7) + '/library')
  const { items } = await manifest.json()
  assert.equal(items.length, 1)
  const base = '/local/' + url.hash.slice(7)
  const headers = { 'X-SignalCrate': 'connect', 'Sec-Fetch-Site': 'same-origin' }
  const session = await (await request('/connect', { method: 'POST', headers })).json()
  assert.equal(session.libraries.length, 2)
  assert.deepEqual(session.folders, ['music', 'extra'])
  assert.equal(session.initialCount, 2)
  const cached = await (await request(session.library + '?resume=true')).json()
  assert.equal(cached.reused, true)
  await writeFile(join(music, 'second.mp3'), 'new file')
  const changed = new Date(Date.now() - 10000)
  await utimes(music, changed, changed)
  const latest = await (await request(session.library + '?resume=true')).json()
  assert.equal(latest.items.length, 2)
  assert.equal(latest.reused, undefined)
  assert.equal(latest.items.find(item => item.name === 'signal.mp3').url, items[0].url)
  const second = session.libraries[1]
  assert.equal((await (await request(second + '?recursive=false')).json()).items.length, 0)
  const album = await (await request(second)).json()
  assert.equal(album.items[0].name, 'album/song.flac')
  assert.equal(await (await request(album.items[0].url)).text(), 'fLaC')
  assert.equal((await request(base + '/choose', { method: 'POST', headers: {
    'X-SignalCrate': 'choose', 'Sec-Fetch-Site': 'cross-site'
  } })).status, 403)
  const queued = once(worker, 'message')
  worker.send('hold')
  await queued
  let completed = false
  const playback = request(items[0].url, { headers: { Range: 'bytes=2-5' } })
    .then(async response => {
      const body = await response.text()
      completed = true
      return [response.status, body]
    })
  try {
    assert.equal(await (await request('/')).text(), '<title>SignalCrate</title>')
    const asset = await request('/jackets.webp', { headers: { Range: 'bytes=3-6' } })
    assert.equal(asset.status, 206)
    assert.equal(asset.headers.get('content-range'), 'bytes 3-6/10')
    assert.equal(await asset.text(), 'defg')
    const head = await request('/', { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')
    assert.equal((await request('/example.mp3')).status, 404)
    assert.equal((await request('/', { headers: { Range: 'bytes=100-' } })).status, 416)
    assert.equal(completed, false)
  } finally {
    await (await open(fifo, 'r+')).close()
  }
  assert.deepEqual(await playback, [206, '2345'])
})
