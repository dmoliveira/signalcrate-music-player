const script = new URL('./audio-worker.js', document.baseURI)
export function registerStreams() {
  if (!('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register(script, { type: 'module', scope: './' }).catch(() => {
    // File URLs remain available if workers are disabled or unsupported.
  })
}

export class StreamSession {
  private token?: string
  private worker?: ServiceWorker
  private url?: string
  constructor(private report: (bytes: number, cached: boolean) => void) {
    navigator.serviceWorker?.addEventListener('message', this.message)
    window.addEventListener('pagehide', this.dispose)
  }
  private message = (event: MessageEvent) => {
    if (event.source === this.worker && event.data?.action === 'cache' && event.data.token === this.token) {
      this.report(event.data.bytes, true)
    }
  }
  open(file: File | string, track: string, limit: number, clear: boolean, direct: boolean) {
    const controller = navigator.serviceWorker?.controller
    if (!direct && controller?.scriptURL === script.href) {
      this.token = crypto.randomUUID()
      this.worker = controller
      const id = typeof file === 'string' ? file : JSON.stringify([track, file.size, file.lastModified])
      try {
        controller.postMessage({ action: 'open', token: this.token, file, id, limit, clear })
        return new URL('./stream/' + this.token, script).href
      } catch {
        // Some browsers cannot transfer file references to the worker.
      }
    }
    this.disposeWorker()
    this.report(0, false)
    if (typeof file === 'string') return file
    this.url = URL.createObjectURL(file)
    return this.url
  }
  get streaming() { return !!this.worker && !this.url }
  resize(limit: number) {
    this.worker?.postMessage({ action: 'resize', token: this.token, limit })
  }
  clear() {
    this.worker?.postMessage({ action: 'clear', token: this.token })
    this.report(0, this.streaming)
  }
  close(clear: boolean) {
    this.worker?.postMessage({ action: 'close', token: this.token, clear })
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = undefined
    if (clear) this.report(0, false)
  }
  private disposeWorker() {
    this.worker?.postMessage({ action: 'dispose', token: this.token })
    this.worker = undefined
    this.token = undefined
  }
  dispose = () => {
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = undefined
    this.disposeWorker()
    navigator.serviceWorker?.removeEventListener('message', this.message)
    window.removeEventListener('pagehide', this.dispose)
  }
}
