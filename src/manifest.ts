type Manifest = {
  folder: string; items: { name: string; url: string }[]; skipped: number
  scannedAt?: number; reused?: boolean
}
export type Progress = (folders: number, tracks: number, total?: number, path?: string) => void

export async function readManifest(response: Response, progress: Progress): Promise<Manifest> {
  if (!response.body || !response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
    return response.json()
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let partial = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw new Error('Scan interrupted')
      const lines = value.split('\n')
      lines[0] = partial + lines[0]
      partial = lines.pop()!
      for (const line of lines) {
        const item = JSON.parse(line)
        if (Array.isArray(item.items)) return item
        if (!Number.isSafeInteger(item.folders) || !Number.isSafeInteger(item.tracks)) throw new Error('Invalid scan progress')
        if (item.total === undefined) progress(item.folders, item.tracks)
        else {
          if (!Number.isSafeInteger(item.total) || item.total < item.folders || item.folders < 0 || item.tracks < 0 ||
              typeof item.path !== 'string') throw new Error('Invalid scan progress')
          progress(item.folders, item.tracks, item.total, item.path)
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}
