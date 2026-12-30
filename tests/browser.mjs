// Run after npm run build. All media comes from test tones on loopback.
// The second origin exercises both CORS-enabled and native audio playback.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { chromium, webkit, firefox } from 'playwright'
import { preview } from 'vite'

function wav(side) {
  const channels = side === 'mono' ? 1 : 2
  const hz = 22050, frames = hz * 36
  const data = Buffer.alloc(44 + frames * 2 * channels)
  data.write('RIFF')
  data.writeUInt32LE(data.length - 8, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(channels, 22)
  data.writeUInt32LE(hz, 24)
  data.writeUInt32LE(hz * channels * 2, 28)
  data.writeUInt16LE(channels * 2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(data.length - 44, 40)
  for (let i = 0; i < frames; i++) {
    const sample = Math.round(11800 * Math.sin(2 * Math.PI * i * 440 / hz))
    data.writeInt16LE(sample, 44 + (i * channels + (side === 'right' ? 1 : 0)) * 2)
  }
  return data
}
const clips = ['left', 'right', 'mono'].map(side => ({
  name: side + '.wav', mimeType: 'audio/wav', buffer: wav(side)
}))

const reads = []
const channel = createServer((req, res) => {
  const path = req.url.split('?')[0]
  reads.push({ path, origin: req.headers.origin, referrer: req.headers.referer })
  if (path === '/delay' || path === '/late.pls') return // abort when the user switches back
  if (path !== '/plain' && path !== '/blocked.pls') res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Headers', 'Range')
    return res.writeHead(204).end()
  }
  if (path === '/selection.m3u') {
    const host = 'http://127.0.0.1:' + channel.address().port
    return res.writeHead(200, { 'Content-Type': 'audio/x-mpegurl' })
      .end('#EXTM3U\n#EXTINF:36,Harbor\n' + host + '/audio\n' + host + '/nested.pls')
  }
  if (!['/radio', '/audio', '/plain'].includes(path)) return res.writeHead(404).end()
  const data = clips[2].buffer
  const range = /^bytes=(\d+)-(\d*)/.exec(req.headers.range || '')
  const start = range ? Number(range[1]) : 0
  const end = range?.[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1
  if (range) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + data.length)
  res.setHeader('Content-Length', end - start + 1)
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Type', 'audio/wav')
  res.setHeader('Cache-Control', 'no-store')
  res.writeHead(range ? 206 : 200).end(data.subarray(start, end + 1))
})

async function verify(engine, app, origin) {
  reads.length = 0
  const log = (...args) => console.log(engine.name(), ...args)
  const browser = await engine.launch({ headless: true })
  let step = 'load'
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 860 } })
    page.setDefaultTimeout(45000)
    const errors = [], external = []
    page.on('pageerror', err => errors.push(err.message))
    page.on('request', req => {
      const url = new URL(req.url())
      if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') external.push(url.origin)
    })
    // Silence the test output after SignalCrate's meters, without muting the
    // signal under test or changing system volume.
    await page.addInitScript(origin => {
      const AudioGraph = window.AudioContext
      window.AudioContext = class extends AudioGraph {
        get destination() {
          if (!this.sink) {
            this.sink = this.createGain()
            this.sink.gain.value = 0
            this.sink.connect(super.destination)
          }
          return this.sink
        }
      }
      const sound = window.Audio
      window.instances = []
      window.rainwaveRequests = []
      const fetch = window.fetch.bind(window)
      window.fetch = (input, options) => {
        if (input !== 'https://rainwave.cc/api4/info?sid=2') return fetch(input, options)
        window.rainwaveRequests.push(input)
        return Promise.resolve(Response.json({ all_stations_info: { 2: { title: 'Fixture broadcast', artists: 'Test artist' } } }))
      }
      window.Audio = class extends sound {
        get src() { return super.src }
        set src(value) {
          if (value === 'https://relay.rainwave.cc/ocremix.mp3') {
            window.rainwaveRequests.push(value)
            super.src = origin + '/plain'
          } else super.src = value
        }
        constructor(...args) {
          super(...args)
          window.instances.push(this)
        }
      }
    }, origin)
    const click = (name, area = page) => area.getByRole('button', { name, exact: true }).click()
    const radio = page.getByRole('dialog', { name: 'Radio & streams' })
    const url = page.getByLabel('Stream or website address')
    const heading = page.locator('.track-top strong')
    const seek = page.getByRole('slider', { name: 'Seek', exact: true })
    const active = () => page.waitForFunction(() => document.querySelector('.live-progress')?.dataset.status === 'playing')
    const title = text => page.waitForFunction(name => document.querySelector('.track-top strong')?.textContent === name, text)
    await page.goto(app)
    await click('Radio and streams')
    assert.equal(await url.evaluate(el => document.activeElement === el), true)
    await url.fill('https://ocremix.org/')
    assert.equal(await radio.getByRole('button', { name: 'Website' }).getAttribute('aria-pressed'), 'true')
    assert.equal(await radio.getByRole('link', { name: 'Open', exact: true }).getAttribute('href'), 'https://ocremix.org/')
    await click('Save', radio)
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('Open M3U or PLS', radio)])
    const list = '[playlist]\nFile1=' + origin + '/radio\nTitle1=Ocean Radio\nFile2=ftp://ignored'
    await chooser.setFiles({name:'radio.pls',mimeType:'audio/x-scpls',buffer:Buffer.from(list)})
    await radio.locator('.station button').filter({ hasText: 'Ocean Radio' }).click()
    await click('Save', radio)
    await radio.getByRole('button', { name:'Play Ocean Radio' }).waitFor()
    assert.deepEqual(reads, [])
    step = 'station list preview'
    await radio.locator('input[type=file]').dispatchEvent('cancel', { bubbles: true })
    assert.equal(await url.inputValue(), list.split('\n')[1].slice(6))
    await click('Edit Ocean Radio', radio)
    await url.fill(origin + '/radio2')
    await click('Update', radio)
    await click('Edit Ocean Radio', radio)
    assert.equal(await url.inputValue(), origin + '/radio2')
    assert.equal(await radio.locator('.station').count(), 2)
    await url.fill(origin + '/radio')
    await click('Update', radio)
    await click('Clear address', radio)
    await url.fill(origin + '/selection.m3u')
    assert.deepEqual(reads, [])
    await click('Preview', radio)
    await radio.getByText('Harbor', { exact: true }).click()
    assert.equal(await url.inputValue(),origin + '/audio')
    assert.equal(await radio.getByRole('button',{ name: 'Audio file' }).getAttribute('aria-pressed'),'true')
    assert.deepEqual(reads.map(x => x.path),['/selection.m3u'])
    assert.equal(reads[0].referrer, undefined)
    await url.fill(origin + '/blocked.pls')
    await click('Preview', radio)
    await radio.getByText(/host blocked/).waitFor()
    await url.fill(origin + '/late.pls')
    await click('Preview', radio)
    await click('Cancel', radio)
    assert.equal(await radio.locator('.station').count(), 2)
    assert.ok(!reads.some(x => ['/radio','/radio2','/audio'].includes(x.path)))
    reads.length = 0
    log('Preview fetched only the selected list, handled cancellation and preserved saved stations')
    await click('Close', radio)
    await page.reload()
    await page.locator('.credits').waitFor()
    assert.deepEqual(reads, [])
    log('Website and station saved without requesting any audio')
    step = 'file picker and link drop'
    const files = page.locator('input[type=file]').first()
    await page.locator('.deck').evaluate((deck, address) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.setData('text/uri-list', address)
      deck.dispatchEvent(new DragEvent('drop', {bubbles:true, cancelable:true, dataTransfer}))
    }, origin + '/radio?once=1')
    await radio.waitFor()
    assert.equal(await url.inputValue(),origin + '/radio?once=1')
    await click('Close', radio)
    await click('Radio and streams')
    assert.equal(await url.inputValue(),'')
    await click('Close', radio)
    await files.setInputFiles({name:'radio.pls',mimeType:'audio/x-scpls',buffer:Buffer.from(list)})
    await radio.getByRole('button',{ name:'Close station preview' }).waitFor()
    await click('Close', radio)
    assert.deepEqual(reads, [])
    step = 'stereo meters'
    await page.locator('input[type=file]').first().setInputFiles(clips)
    await title('left')
    const room = page.locator('dialog.room')
    await click('Listening room')
    await click('Tape', room)
    const meter = async side => {
      await page.waitForFunction(target => {
        const [a, b] = Array.from(document.querySelectorAll('.tape-deck .vu-arm'),
          node => Number(node.getAttribute('transform').slice(7, -1)))
        return target === 'left' ? a > -20 && b < -45 : target === 'right' ? b > -20 && a < -45 : a > -20 && b > -20
      }, side)
      log(side, 'passed')
    }
    await meter('left')
    await click('Next', room)
    await meter('right')
    await click('Next', room)
    await meter('mono')
    await click('Pause', room)
    await room.locator('[aria-label=Seek]').press('Home')
    const pack = room.locator('.tape-pack').first()
    const supply = await pack.getAttribute('transform')
    await room.locator('[aria-label=Seek]').press('PageUp')
    await page.waitForFunction(value => document.querySelector('.tape-pack').getAttribute('transform') !== value, supply)
    await click('Close listening room', room)
    step = 'jump search'
    await page.keyboard.press('j')
    const search = page.getByRole('combobox', { name: 'Search all tracks' })
    await search.waitFor()
    assert.ok(await search.evaluate(el => el === document.activeElement))
    await page.keyboard.type('rihgt')
    await page.keyboard.press('Shift+Enter')
    await page.locator('.jump').waitFor({ state: 'hidden' })
    await page.keyboard.press('Control+k')
    await search.fill('left')
    await page.keyboard.press('Enter')
    await title('left')
    await click('Pause')
    await click('Show time remaining')
    await seek.press('PageUp')
    const at = Number(await seek.inputValue())
    assert.ok(at > 1)
    await page.getByLabel('Find a track').fill('right')
    await click('Find current track')
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-current') === 'true')
    log('Jump, filtered track location and seek passed')
    step = 'mixed playlist'
    await files.setInputFiles({name:'mix.m3u',mimeType:'audio/x-mpegurl',
      buffer:Buffer.from('left.wav\n'+origin+'/radio\n')})
    const mix = page.getByRole('dialog',{name:'Import playlist'})
    await mix.getByText('1 track matched').waitFor()
    await click('Review online links separately',mix)
    await radio.getByRole('button',{ name:'Close station preview' }).waitFor()
    await click('Close',radio)
    assert.deepEqual(reads, [])
    log('Link drop, station file, mixed M3U and discarded one-time addresses passed')
    step = 'play a station'
    await page.keyboard.press('r')
    await click('Play Ocean Radio', radio)
    await active()
    assert.equal(await heading.textContent(), 'Ocean Radio')
    assert.equal(await seek.count(), 0)
    assert.equal(await page.locator('.eq').count(), 1)
    assert.equal(await page.evaluate(() => window.instances[0].getAttribute('src')), null)
    assert.ok(reads.length && reads.every(req => !req.referrer))
    await click('Pause')
    assert.equal(await page.evaluate(() => window.instances.at(-1).getAttribute('src')), null)
    await click('Play')
    await active()
    await click('Return to local music')
    await title('left')
    assert.ok(Math.abs(Number(await seek.inputValue()) - at) < .2)
    await click('Play')
    await page.waitForFunction(t => window.instances[0].currentTime > t + .1, at)
    await click('Pause')
    await click('Next')
    await title('right')
    await click('Pause')
    log('Radio handoff preserved the prior position and priority queue')
    step = 'online audio'
    await click('Radio and streams')
    await click('Audio file', radio)
    await url.fill(origin + '/audio?once=1')
    assert.ok(await radio.getByRole('button', {name:'Save',exact:true}).isDisabled())
    await click('Play', radio)
    await page.waitForFunction(() => Number(document.querySelector('[aria-label=Seek]').max) > 30 && window.instances.at(-1).currentTime > .1)
    await click('Pause')
    await seek.press('PageUp')
    const mark = Number(await seek.inputValue())
    await click('Play')
    await page.waitForFunction(t => window.instances.at(-1).currentTime > t+.1, mark)
    await click('Mute')
    await click('Radio and streams')
    await click('Live radio', radio)
    await url.fill(origin + '/plain')
    await page.getByLabel('Station or link name').fill('Native mode')
    await click('Save', radio)
    await click('Play', radio)
    step = 'native fallback'
    await active()
    await page.locator('.online-message').getByText(/Direct playback/).waitFor()
    assert.equal(await page.locator('.eq').count(), 0)
    assert.ok(await page.evaluate(() => window.instances.at(-1).muted))
    assert.equal(await heading.textContent(), 'Native mode')
    await click('Next')
    await title('Ocean Radio')
    await active()
    await click('Listening room')
    await click('Return to local music', room)
    await click('Close listening room', room)
    await title('right')
    log('Online file, no-CORS fallback, station switching and room controls passed')
    step = 'errors and cancellation'
    for (const path of ['/missing', '/delay']) {
      await click('Radio and streams')
      await url.fill(origin + path)
      await click('Play', radio)
      if (path === '/missing') {
        await page.locator('.online-message').getByText(/Could not play/).waitFor()
        await click('Retry')
        await page.locator('.online-message').getByText(/Could not play/).waitFor()
      } else {
        const meter = page.getByRole('progressbar', { name: 'Connecting' })
        await meter.waitFor()
        assert.equal(await meter.getAttribute('aria-valuenow'), null)
        assert.match(await meter.getAttribute('aria-valuetext'), /elapsed/)
      }
      await click('Return to local music')
      assert.equal(await page.locator('.load-meter').count(), 0)
      await title('right')
    }
    await click('Radio and streams')
    await click('Remove Native mode', radio)
    await click('Confirm removal of Native mode', radio)
    await click('Close', radio)
    await page.reload()
    await click('Radio and streams')
    assert.equal(await radio.getByRole('button',{name:'Play Native mode'}).count(),0)
    assert.ok(await radio.getByRole('button',{name:'Play Ocean Radio'}).isVisible())
    step = 'OC ReMix'
    await page.setViewportSize({ width: 360, height: 760 })
    await click('Save OC ReMix Radio', radio)
    await radio.getByRole('button', { name: 'OC ReMix Radio saved' }).waitFor()
    assert.deepEqual(await page.evaluate(() => window.rainwaveRequests), [])
    assert.equal(await radio.evaluate(el => el.scrollWidth > el.clientWidth), false)
    await click('Play OC ReMix Radio', radio)
    await active()
    await title('Fixture broadcast')
    assert.ok((await page.locator('.player .source').innerText()).includes('Test artist'))
    assert.deepEqual(await page.evaluate(() => window.rainwaveRequests), [
      'https://relay.rainwave.cc/ocremix.mp3', 'https://rainwave.cc/api4/info?sid=2'
    ])
    await click('Pause')
    await click('Return to local music')
    await title('right')
    await click('Radio and streams')
    await url.fill('https://rainwave.cc/ocremix/')
    assert.equal(await radio.getByRole('button', { name: 'Live radio' }).getAttribute('aria-pressed'), 'true')
    await click('Play', radio)
    await active()
    await title('Fixture broadcast')
    await click('Return to local music')
    await title('right')
    log('OC ReMix shortcut, pasted channel, now playing and radio handoff passed')
    assert.deepEqual(external, [])
    assert.deepEqual(errors, [])
    log('Cancellation, retry, reload, no external requests and no page errors passed')
  } catch (error) {
    log('Failed at', step)
    throw error
  } finally { await browser.close() }
}

channel.listen(0, '127.0.0.1')
await once(channel, 'listening')
const app = await preview({
  build: { outDir: process.env.SC_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false }
})
try {
  const target = 'http://127.0.0.1:' + app.httpServer.address().port + '/'
  const engines = process.env.BROWSER ? [{ chromium, webkit, firefox }[process.env.BROWSER]] : [chromium, webkit]
  for (const engine of engines) await verify(engine, target, 'http://127.0.0.1:' + channel.address().port)
} finally {
  channel.closeAllConnections()
  channel.close()
  await app.close()
}
