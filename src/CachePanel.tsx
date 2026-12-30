import { useEffect } from 'react'
import { Activity, HardDrive, MemoryStick, Trash2, X } from 'lucide-react'
import { Picker } from './Controls'
import { isLauncher } from './launcher'
import { cacheSizes, formatTime, type Profile } from './model'
import type { UpdateProfile, usePlayback } from './playback'

const mib = 1024 * 1024
const label = (size: number) => size > 0 && size < mib
  ? Math.max(1, Math.round(size / 1024)) + ' KiB'
  : Number((size / mib).toFixed(2)) + ' MiB'
const batches = [
  { value: '1', label: '128 KiB', detail: 'One block' },
  { value: '4', label: '512 KiB', detail: 'Balanced' },
  { value: '8', label: '1 MiB', detail: 'Longer reads' }
]

function Gauge({ bytes, current, limit }: { bytes: number; current: number; limit: number }) {
  const maximum = Math.max(1, limit)
  const used = Math.min(bytes, limit)
  const percent = used / maximum * 100
  return <div className="memory-gauge" role="meter" aria-label="Audio cache used"
    aria-valuenow={used} aria-valuemax={maximum} aria-valuemin={0}
    aria-valuetext={limit ? label(used) + ' of ' + label(limit) : 'Cache off'}>
    <svg viewBox="0 0 114 114" aria-hidden="true">
      <circle cx="57" cy="57" r="48" />
      <circle cx="57" cy="57" r="48" pathLength="100" strokeDasharray={percent + ' 100'} />
      <circle cx="57" cy="57" r="48" pathLength="100" strokeDasharray={Math.min(current, used) / maximum * 100 + ' 100'} />
      <circle cx="57" cy="57" r="54" pathLength="100" strokeDasharray=".3 1.7" />
    </svg>
    <strong>{limit ? Math.round(percent) + '%' : 'Off'}</strong>
    <small>{limit ? label(used) : 'Temporary'}</small>
  </div>
}

type Props = { profile: Profile; update: UpdateProfile; playback: ReturnType<typeof usePlayback> }
export function CachePanel({ profile: p, update, playback }: Props) {
  const { cache, buffered, engine, index, position, buffering } = playback
  const player = engine.current
  useEffect(() => { player?.stream.status() }, [player])
  const limit = p.cacheMiB * mib
  const earlier = Math.max(0, cache.bytes - cache.current)
  const range = buffered.find(([start, end]) => start <= position && position < end)
  const status = playback.online ? 'Browser stream' : !player?.audio.src ? 'Ready' : !cache.streaming ? 'Direct playback'
    : buffering ? 'Buffering' : cache.pending ? 'Reading' : 'Connected'

  return <div className="cache-panel">
    <div className="cache-summary">
      <Gauge bytes={cache.bytes} current={cache.current} limit={limit} />
      <div className="memory-legend">
        <strong><MemoryStick />Tab memory</strong>
        <span><i />Current track<b>{label(cache.current)}</b></span>
        <span><i />Earlier tracks<b>{label(earlier)}</b></span>
        <span><i />Available<b>{label(Math.max(0, limit - cache.bytes))}</b></span>
      </div>
    </div>
    <div className="cache-stats">
      <strong><Activity />{status}</strong>
      <span data-tip="Audio already buffered by your browser">{formatTime(range ? range[1] - position : 0)} ahead</span>
      <span data-tip="Blocks reused by playback and tag reads">{cache.hits} {cache.hits === 1 ? 'block' : 'blocks'} reused</span>
      {cache.retries > 0 && <span>{cache.retries} {cache.retries === 1 ? 'retry' : 'retries'}</span>}
    </div>
    <div className="cache-setting">Maximum size
      <Picker label="Maximum cache size" value={String(p.cacheMiB)} change={value => update({ cacheMiB: Number(value) })}
        items={cacheSizes.map(size => ({ value: String(size), label: size ? size + ' MiB' : 'Off' }))} />
    </div>
    {(isLauncher || playback.track?.driveFile) && limit > 0 && <>
      <div className="cache-setting">Network reads
        <Picker label="Network reads" items={batches} value={String(p.networkBlocks)}
          change={value => update({ networkBlocks: Number(value) as Profile['networkBlocks'] })} />
      </div>
      <p>Larger reads combine nearby blocks on the network. Smaller reads suit frequent seeking.</p>
    </>}
    <label className="cache-setting">Clear when changing tracks
      <input type="checkbox" checked={p.clearOnChange} disabled={!limit}
        onChange={event => update({ clearOnChange: event.target.checked })} />
    </label>
    {cache.earlier > 0 && <div className="earlier-tracks">
      <strong>{cache.earlier} earlier {cache.earlier === 1 ? 'track' : 'tracks'} in memory</strong>
      {cache.recent.map(([id, bytes]) => {
        const title = index.get(id)?.title || 'Unavailable track'
        return <div key={id}><span data-tip={title}>{title}</span><small>{label(bytes)}</small>
          <button aria-label={'Release ' + title} data-tip="Release from cache" onClick={() => player?.stream.trim(id)}><X /></button>
        </div>
      })}
      {cache.earlier > cache.recent.length && <small>+{cache.earlier - cache.recent.length} more</small>}
    </div>}
    <div className="cache-actions">
      <button className="outline" disabled={!earlier} onClick={() => player?.stream.trim()}><HardDrive />Clear earlier</button>
      <button className="outline" disabled={!cache.bytes} onClick={() => player?.stream.clear()}><Trash2 />Clear cache</button>
    </div>
    <p>{playback.online ? 'Online playback uses the browser buffer and skips the file cache.' : player?.audio.src && !cache.streaming ? 'Your browser is handling this stream directly.' :
      'Clearing releases cached audio. New reads can fill it again.'} Browser and system buffers are separate.</p>
  </div>
}
