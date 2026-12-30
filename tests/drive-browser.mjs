// The OAuth popup, folder index and audio endpoint are synthetic. Keep the
// real service worker, cache and media element in the browser under test.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit, firefox } from 'playwright'
import { preview } from 'vite'

const wav = Buffer.alloc(44 + 22050 * 2 * 30)
wav.write('RIFF')
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(22050, 24)
wav.writeUInt32LE(44100, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(wav.length - 44, 40)

const dist = process.env.SC_DIST || 'dist'
const worker = await readFile(dist + '/mounted-audio.js', 'utf8')
const reads = []
const folder = (id, name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' })
const file = (id, name) => ({ id, name, mimeType: 'audio/wav', size: String(wav.length), version: '1' })
const root = folder('records', 'Records')

const app = await preview({
  build: { outDir: dist },
  preview: { host: '127.0.0.1', port: 0, open: false },
  plugins: [{
    name: 'drive-fixture',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/mounted-audio.js') {
          res.setHeader('Content-Type', 'text/javascript')
          return res.end(worker.replace('https://www.googleapis.com/drive/v3/', 'http://' + req.headers.host + '/drive/v3/'))
        }
        if (req.url.startsWith('/fixture/drive/v3/')) {
          if (req.headers.authorization !== 'Bearer mock-session') return res.writeHead(401).end()
          const url = new URL(req.url, 'http://127.0.0.1')
          const q = url.searchParams.get('q') || ''
          const files = q.includes('root') ? [root] : q.includes('records') ? [folder('two', 'Disc 2'), file('a', 'Top.wav')]
            : q.includes('two') ? [file('b', 'Inside.wav')] : []
          res.setHeader('Content-Type', 'application/json')
          const json = JSON.stringify(url.pathname.endsWith('/records') ? root : { files })
          if (q.includes('two') && !q.includes('mimeType')) return setTimeout(() => res.end(json), 1500)
          return res.end(json)
        }
        if (!req.url.startsWith('/drive/v3/files/')) return next()
        const range = /^bytes=([0-9]+)-([0-9]+)$/.exec(req.headers.range)
        if (!range || req.headers.authorization !== 'Bearer mock-session') return res.writeHead(403).end()
        const start = Number(range[1]), end = Number(range[2])
        reads.push([start, end])
        res.writeHead(206, { 'Content-Type': 'audio/wav', 'Content-Range': 'bytes ' + start + '-' + end + '/' + wav.length })
        if (start === 0 && end > 32768) {
          res.write(wav.subarray(0, 32768))
          setTimeout(() => res.end(wav.subarray(32768, end + 1)), 1600)
        } else res.end(wav.subarray(start, end + 1))
      })
    }
  }]
})

async function verify(engine, origin) {
  const browser = await engine.launch({ headless: true })
  reads.length = 0
  const page = await browser.newPage({ viewport: { width: 390, height: 815 } })
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const button = (name, area = page) => area.getByRole('button', { name, exact: typeof name === 'string' })
  const click = (name, area) => button(name, area).click()
  const popup = page.locator('dialog[open]')
  let step = 'sign-in'
  try {
    await page.addInitScript(() => {
      const fetch = window.fetch.bind(window)
      window.fetch = (input, options) => {
        const url = new URL(input, location.href)
        if (url.origin === 'https://www.googleapis.com') {
          return fetch('/fixture' + url.pathname + url.search, options)
        }
        return fetch(input, options)
      }
      window.audios = []
      window.Audio = class extends Audio { constructor(...args) { super(...args); window.audios.push(this) } }
      window.google = { accounts: { oauth2: {
        initTokenClient: config => ({ requestAccessToken() {
          window.scope = config.scope
          config.callback({ access_token: 'mock-session', expires_in: 3600, scope: config.scope })
        } }),
        revoke: () => { window.revoked = true }
      } } }
    })
    await page.goto(origin)
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    const signIn = async () => {
      const id = page.getByLabel('Google OAuth web client ID')
      if (await id.count() && !await id.inputValue()) {
        await page.getByText('Set up browser access', { exact:true }).click()
        await id.fill('demo.apps.googleusercontent.com')
      }
      await click('Connect Google Drive')
      await click('Continue with Google')
    }
    await click('Add folder or files')
    await click(/^Google Drive /, popup)
    await signIn()
    assert.equal(await page.evaluate(() => window.scope), 'https://www.googleapis.com/auth/drive.readonly')
    step = 'browse'
    await page.getByRole('region', { name: 'Google Drive folders' }).waitFor()
    await popup.getByRole('alert').or(button('Records')).first().waitFor()
    assert.equal(await popup.getByRole('alert').count(), 0, await popup.innerText())
    await click('Records')
    await popup.getByLabel('Include subfolders').uncheck()
    await click('Explore this folder')
    await popup.getByText('1 track', { exact: true }).first().waitFor()
    await click('Back')
    await popup.getByLabel('Include subfolders').check()
    await page.getByLabel('Google Drive folder link').fill('https://drive.google.com/drive/folders/records')
    await click('Open', popup)
    await popup.locator('.builder-path strong').filter({ hasText: 'Records' }).waitFor()
    await click('Explore this folder')
    const scan = popup.getByRole('progressbar', { name: 'Scanning folders' })
    await scan.waitFor()
    await page.waitForFunction(() => document.querySelector('.load-track')?.getAttribute('aria-valuenow') === '50')
    assert.match(await scan.getAttribute('aria-valuetext'), /Disc 2.*1 of 2 folders/)
    await click('Browse folders')
    await click(/^Disc 2 /)
    await click('New playlist', popup)
    await page.getByLabel('New playlist name').fill('My music')
    assert.equal(reads.length, 0)
    await click('Create with 1 track')
    await page.locator('.row-label').first().waitFor()
    step = 'play'
    await page.locator('.row-label').first().click()
    const block = page.getByRole('progressbar', { name: 'Reading audio' })
    await block.waitFor()
    // Different media engines request different initial ranges.
    const [start, end] = reads[0]
    assert.equal(start, 0)
    const total = end + 1
    const expected = Math.floor(32768 / total * 100)
    assert.equal(Number(await block.getAttribute('aria-valuenow')), expected)
    assert.ok((await block.getAttribute('aria-valuetext')).includes('Inside.wav · 32 KiB / ' + total / 1024 + ' KiB'))
    assert.equal(await block.evaluate(el => el.closest('.load-meter').scrollWidth > el.closest('.load-meter').clientWidth), false)
    await page.waitForFunction(() => window.audios.some(a => a.currentTime > .1 || a.error))
    await block.waitFor({ state: 'hidden' })
    assert.ok(await page.evaluate(() => window.audios.some(a => a.currentTime > .1)), 'Playback failed')
    assert.ok(reads.length > 0)
    assert.ok(reads.every(([a, b]) => b - a < 1024 * 1024))
    assert.ok(await page.evaluate(() => window.audios.every(a => !a.src.includes('mock-session'))))
    step = 'disconnect'
    await click('Sources')
    await click('Disconnect Google Drive')
    assert.equal(await page.evaluate(() => window.revoked), true)
    assert.equal(await page.evaluate(() => Object.values(localStorage).concat(Object.values(sessionStorage))
      .some(value => value.includes('mock-session'))), false)
    await button('Reconnect Drive · Records').waitFor()
    await click('Close', popup)
    await page.reload()
    await click('Sources')
    await click('Reconnect Drive · Records')
    await signIn()
    await popup.getByText('2 of 2 linked').waitFor()
    await click('Close', popup)
    assert.equal(await page.locator('.playlist .tabs span').first().innerText(), '1')
    assert.equal(await page.locator('.playlist .tabs span').last().innerText(), '2')
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'Drive scan and byte progress, range playback, disconnect and reload passed')
    step = 'Drive for desktop'
    const desktop = await browser.newPage()
    await desktop.addInitScript(() => { window.showDirectoryPicker = undefined })
    const dir = await mkdtemp(join(tmpdir(), 'sc-drive-'))
    try {
      await mkdir(join(dir, 'Album'))
      await writeFile(join(dir, 'Album', 'Track.wav'), wav)
      await desktop.goto(origin)
      await click('Add folder or files', desktop)
      await click(/^Google Drive /, desktop.locator('dialog'))
      const [chooser] = await Promise.all([desktop.waitForEvent('filechooser'), click(/^Drive for desktop/, desktop)])
      await chooser.setFiles(dir)
      await desktop.locator('.row-label').first().waitFor()
      assert.equal(await desktop.locator('.playlist .tabs span').first().innerText(), '1')
      console.log(engine.name(), 'Drive for desktop folder picker passed')
    } finally {
      await desktop.close()
      await rm(dir, { recursive: true, force: true })
    }
  } catch (error) {
    console.error(engine.name(), step, errors, (await page.locator('body').innerText()).slice(-340))
    throw error
  } finally { await browser.close() }
}
try {
  const origin = 'http://127.0.0.1:' + app.httpServer.address().port + '/'
  const engines = process.env.BROWSER ? [{ chromium, webkit, firefox }[process.env.BROWSER]] : [chromium, webkit]
  for (const engine of engines) await verify(engine, origin)
} finally { await app.close() }
