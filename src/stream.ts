export type DriveAudio = {
  kind: 'drive'
  id: string
  size: number
  type: string
  version: string
  accessToken: string
  resourceKey?: string
}
export type StreamFile = File | string | DriveAudio
export type Transfer = { done: number; total: number; started: number }
export const idleCache = {
  transfer: undefined as Transfer | undefined,
  bytes: 0, current: 0, earlier: 0, recent: [] as [string, number][],
  hits: 0, reads: 0, retries: 0, pending: 0, streaming: false
}
export type CacheState = typeof idleCache

const script = new URL('./audio-worker.js', document.baseURI)
export function registerStreams() {
  if (!('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register(script, { type: 'module', scope: './', updateViaCache: 'none' }).catch(() => {
    // File URLs remain available if workers are disabled or unsupported.
  })
}

export class StreamSession {
  private token?: string
  private worker?: ServiceWorker
  private source?: { file: StreamFile; track: string; id: string; batch: number; limit: number }
  private url?: string
  constructor(private report: (state: CacheState) => void) {
    navigator.serviceWorker?.addEventListener('message', this.message)
    window.addEventListener('pagehide', this.pageHide)
  }
  private message = (event: MessageEvent) => {
    if (!this.token || event.data?.token !== this.token) return
    if (event.data.action === 'restore' && event.ports[0]) {
      if (this.source && event.source === this.controller()) {
        try { event.ports[0].postMessage({ ...this.source, token: this.token }) }
        catch { event.ports[0].postMessage(null) }
      } else event.ports[0].postMessage(null)
      return
    }
    if (event.source === this.worker && event.data.action === 'cache') {
      const { transfer, bytes, current = bytes, earlier, recent, hits, reads, retries, pending } = event.data
      this.report({ transfer, bytes, current, earlier: earlier || 0, recent: recent || [], hits: hits || 0,
        reads: reads || 0, retries: retries || 0, pending: pending || 0, streaming: this.streaming })
    }
  }
  private controller() {
    const current = navigator.serviceWorker?.controller
    if (current?.scriptURL !== script.href) return
    if (this.worker) this.worker = current
    return current
  }
  private send(action: string, options = {}) {
    if (!this.worker || !this.token) return
    try {
      this.controller()?.postMessage({ action, token: this.token, ...options })
    } catch {
      // An update may retire the old worker during a pause or track change.
      this.report({ ...idleCache, streaming: this.streaming })
    }
  }
  status() { this.send('status') }
  open(file: StreamFile, track: string, limit: number, batch: number, clear: boolean, direct: boolean) {
    const controller = this.controller()
    if (!direct && controller) {
      const token = crypto.randomUUID()
      const id = typeof file === 'string' ? file : JSON.stringify([track, file.size, file instanceof File ? file.lastModified : file.version])
      try {
        const source = { file, id, track, limit, batch }
        controller.postMessage({ action: 'open', token, ...source, clear })
        this.worker = controller
        this.source = source
        this.token = token
        this.report({ ...idleCache, streaming: true })
        return new URL('./stream/' + token, script).href
      } catch {
        // Some browsers cannot transfer file references to the worker.
      }
    }
    this.disposeWorker()
    this.report(idleCache)
    if (typeof file === 'string') return file
    if (!(file instanceof File)) throw new Error('Google Drive requires a service worker.')
    this.url = URL.createObjectURL(file)
    return this.url
  }
  get streaming() { return !!this.source && !this.url }
  resize(limit: number, batch: number) {
    if (this.source) Object.assign(this.source, { limit, batch })
    this.send('resize', { limit, batch })
  }
  trim(track?: string) {
    this.send(track ? 'evict' : 'trim', { track })
  }
  clear() {
    this.send('clear')
    this.report({ ...idleCache, streaming: this.streaming })
  }
  close(clear: boolean) {
    this.source = undefined
    this.send('close', { clear })
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = undefined
    if (clear) this.report(idleCache)
  }
  private disposeWorker() {
    this.source = undefined
    this.send('dispose')
    this.worker = undefined
    this.token = undefined
  }
  private pageHide = (event: PageTransitionEvent) => {
    if (!event.persisted) this.dispose()
  }
  dispose = () => {
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = undefined
    this.disposeWorker()
    navigator.serviceWorker?.removeEventListener('message', this.message)
    window.removeEventListener('pagehide', this.pageHide)
  }
}
