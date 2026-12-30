import { useMemo } from 'react'
import { Cloud, FolderOpen, RefreshCw, Search } from 'lucide-react'
import { followFolder } from './catalog'
import { Picker } from './Controls'
import type { Profile } from './model'
import type { UpdateProfile } from './playback'

export type ScanInfo = { scannedAt?: number; reused?: boolean; skipped?: number; failed?: boolean }

export function SourceStatus({ profile, update, busy, available, scans, mounted, saved, refresh, preview }: {
  profile: Profile; update: UpdateProfile; busy: boolean; available: Set<string>
  scans: Map<string, ScanInfo>; mounted: string[]; saved: Set<string>
  refresh: (folder: string) => void; preview: (folder: string) => void
}) {
  const counts = useMemo(() => {
    const tally = new Map<string, { total: number; ready: number }>()
    for (const track of profile.tracks) {
      if (!track.folder) continue
      const entry = tally.get(track.folder) ?? { total: 0, ready: 0 }
      entry.total++
      if (available.has(track.id)) entry.ready++
      tally.set(track.folder, entry)
    }
    return tally
  }, [profile.tracks, available])
  if (!profile.folders.length) return null
  const choices = [{ value: '', label: 'Library only' }, ...profile.lists.map(item => ({ value: item.id, label: item.name }))]
  return <div className="source-status">
    <h3>Folder connections</h3>
    {profile.folders.map(folder => {
      const info = scans.get(folder)
      const { ready, total } = counts.get(folder) ?? { ready: 0, total: 0 }
      const drive = profile.driveFolders?.some(root => root.folder === folder)
      const local = drive ? ready > 0 : mounted.includes(folder)
      const action = local || (!drive && saved.has(folder)) ? 'Refresh' : 'Reconnect'
      const target = profile.folderLists.find(item => item.folder === folder)?.list
      return <section key={folder} className="source-entry" aria-label={folder}>
        <div>
          {drive ? <Cloud /> : <FolderOpen />}
          <div>
            <strong>{folder}</strong>
            <small>{ready.toLocaleString()} of {total.toLocaleString()} linked</small>
          </div>
          {local && !drive && <button aria-label={'Explore ' + folder} data-tip="Explore folder" disabled={busy} onClick={() => preview(folder)}><Search /></button>}
          <button disabled={busy} aria-label={action + ' ' + folder} onClick={() => refresh(folder)}><RefreshCw />{action}</button>
        </div>
        {info?.failed ? <p role="status">{drive ? 'Check Google Drive access, then reconnect.' : 'Scan failed. Remount the share, then refresh.'}</p>
          : info?.scannedAt && <small>{info.reused ? 'Saved index' : 'Scanned'} · {new Date(info.scannedAt).toLocaleString()}
            {!!info.skipped && ' · ' + info.skipped + ' skipped'}</small>}
        <div className="source-target">
          <span>New tracks</span>
          <Picker label={'New tracks from ' + folder} items={choices} value={target ?? ''}
            change={list => update(prev => followFolder(prev, folder, list))} />
        </div>
      </section>
    })}
    <p>Refresh checks for changes. The destination applies to newly discovered songs and leaves existing playlists in place.</p>
  </div>
}
