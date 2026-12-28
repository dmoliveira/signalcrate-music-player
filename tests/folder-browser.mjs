// Real HTTP launcher and generated folder fixtures on a private port. Never
// open the user's launcher or invoke a native file dialog in this test.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, utimes, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { chromium, webkit, firefox } from 'playwright'

async function verify(engine, origin, base) {
  const browser = await engine.launch({ headless: true })
  const root = join(base, 'takes')
  const changed = join(root, 'V2', 'bonus.mp3')
  let step = 'open'
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 810 } })
    page.setDefaultTimeout(20000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('filechooser', () => errors.push('Unexpected file picker'))
    page.context().on('request', r => {
      const url = new URL(r.url())
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        if (url.origin !== origin) errors.push('External request')
        if (/^\/local\/[^/]+\/[a-f0-9-]{36}$/.test(url.pathname)) errors.push('Preview requested audio')
      }
    })
    const button = (name, area = page) => area.getByRole('button', { name, exact: typeof name === 'string' })
    const click = (name, area) => button(name, area).click()
    const popup = page.locator('dialog[open]')
    const counts = async (listed, library) => {
      await page.waitForFunction(([listed, library]) => {
        const tabs = document.querySelectorAll('.playlist .tabs span')
        return tabs[0]?.textContent === String(listed) && tabs[3]?.textContent === String(library)
      }, [listed, library])
    }
    await page.goto(origin)
    await click('Play')
    await click('Explore takes')
    await click('Browse folders')
    await click(/^V1 /)
    await popup.getByText('2 tracks', { exact: true }).first().waitFor()
    await click('Parent folder')
    await click('Back')
    await click('Close', popup)
    await counts(0, 0)
    step = 'disable subfolders'
    await click('Add folder or files')
    await popup.getByLabel('Include subfolders').uncheck()
    await click('Explore takes')
    await popup.getByText(/No tracks at the top level/).waitFor()
    await click('Back')
    await popup.getByLabel('Include subfolders').check()
    step = 'select exact versions without reading the audio'
    await click('Explore takes')
    await click(/^master/)
    await page.getByRole('combobox', { name: 'File format' }).click()
    await page.getByRole('option', {name: /^MP3/}).click()
    assert.ok(await button('Add 0 tracks').isDisabled())
    await click('Reset')
    await click(/^master/)
    await click('New playlist', popup)
    await page.getByLabel('New playlist name').fill('Masters')
    await click('Create with 2 tracks')
    await counts(2, 4)
    step = 'restore only selected roots'
    await page.reload()
    await page.locator('.library-actions .accent:enabled').waitFor()
    await counts(2, 4)
    await page.waitForFunction(() => document.querySelector('.connected')?.textContent.includes('takes'))
    assert.equal(await page.locator('.row-source.offline').count(), 0)
    step = 'new music routing and refresh'
    await click('Sources')
    await page.getByRole('combobox', {name:'New tracks from takes'}).click()
    await page.getByRole('option', {name:'My playlist'}).click()
    await writeFile(changed, 'fixture')
    await click('Refresh takes')
    await popup.getByText('5 of 5 linked').waitFor()
    await click('Close', popup)
    await counts(2, 5)
    await page.getByRole('combobox',{name:'Choose playlist'}).click()
    await page.getByRole('option',{name:/^My playlist/}).click()
    await counts(1, 5)
    step = 'missing share and retry'
    await rename(root, root + '-offline')
    await click('Sources')
    await click('Refresh takes')
    await popup.getByText(/Scan failed/).waitFor()
    await counts(1, 5)
    await rename(root + '-offline', root)
    await click('Refresh takes')
    await popup.getByText(/Scanned ·/).waitFor()
    await click('Close', popup)
    await counts(1, 5)
    step = 'library builder'
    await click('Organize playlist')
    await click('Build from library')
    await click(/^preview/)
    await page.getByLabel('New playlist name').fill('masters')
    assert.ok(await button('Create with 2 tracks').isDisabled())
    await page.getByLabel('New playlist name').fill('Previews')
    await click('Create with 2 tracks')
    await counts(2, 5)
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'Folder preview, subfolders, filtering, playlist routing, offline retry and reload passed')
  } catch (e) {
    console.error(engine.name(), 'Failed at', step)
    throw e
  } finally {
    await browser.close()
    await rm(changed, { force:true })
    // Invalidate the launcher's short-lived snapshot between browser engines.
    await utimes(root, new Date(), new Date()).catch(() => {})
  }
}

const dir = await mkdtemp(join(tmpdir(), 'signalcrate-browser-'))
let worker
try {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  const origin = 'http://127.0.0.1:' + port
  const other = join(dir, 'other')
  await mkdir(other)
  await writeFile(join(other, 'unrelated.wav'), 'fixture')
  for (const name of ['V1', 'V2']) {
    const album = join(dir, 'takes', name)
    await mkdir(album, { recursive: true })
    for (const file of ['master.flac', 'preview.mp3']) await writeFile(join(album, file), 'fixture')
  }
  await cp(process.env.SC_DIST || 'dist', join(dir, 'dist'), { recursive:true })
  const assets = join(dir, 'dist', 'assets')
  for (const file of await readdir(assets)) {
    if (!file.endsWith('.js')) continue
    const path = join(assets, file)
    const content = await readFile(path, 'utf8')
    if (content.includes('127.0.0.1:4187')) await writeFile(path, content.replaceAll('http://127.0.0.1:4187', origin))
  }
  const script = await readFile('local.mjs', 'utf8')
  const launcher = script.replace('const port = 4187', 'const port = ' + port)
  assert.notEqual(launcher, script)
  await writeFile(join(dir, 'local.mjs'), launcher)
  worker = fork(join(dir, 'local.mjs'), [other, join(dir, 'takes')], { cwd:dir, silent:true })
  const lines = createInterface(worker.stdout)
  await new Promise((resolve, reject) => {
    worker.once('error', reject)
    worker.once('exit', () => reject(new Error('Test launcher exited')))
    lines.on('line', line => { if (line.startsWith(origin + '/#local=')) resolve() })
  })
  const engines = process.env.BROWSER ? [{ chromium, webkit, firefox }[process.env.BROWSER]] : [chromium, webkit]
  for (const engine of engines) await verify(engine, origin, dir)
} finally {
  if (worker && worker.exitCode === null && worker.signalCode === null) {
    const exit = once(worker, 'exit')
    worker.kill()
    await exit
  }
  await rm(dir, { recursive:true, force:true })
}
