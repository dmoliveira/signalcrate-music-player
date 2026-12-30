import type { ReactNode } from 'react'
import { Cloud, ChevronRight, FileMusic, FolderOpen, HardDrive, ListMusic, Radio, Search } from 'lucide-react'
import { isLauncher, launcherOrigin } from './launcher'
import { trackCount } from './catalog'
import type { Profile } from './model'

export function AddMusic({ profile, folders, busy, error, subfolders, useFolder, explore, chooseFolder, chooseFiles, build, online, drive }: {
  profile: Profile; folders: string[]; busy: boolean; error: boolean; subfolders: ReactNode
  useFolder: (folder: string) => void; explore: (folder: string) => void
  chooseFolder: () => void; chooseFiles: () => void; build: () => void; online: () => void; drive: () => void
}) {
  const list = profile.lists.find(item => item.id === profile.list)!
  const counts = new Map<string, number>()
  for (const track of profile.tracks) {
    if (track.folder) counts.set(track.folder, (counts.get(track.folder) || 0) + 1)
  }
  return <div className="add-music">
    <div className="add-target">
      <div><ListMusic /><strong>{list.name}</strong></div>
      {subfolders}
    </div>
    {error && <p role="alert">Launcher unavailable. Reopen SignalCrate.command, then try again.</p>}
    {!!folders.length && <>
      <h3>Mounted folders</h3>
      <div className="mounted-sources">
        {folders.map(folder => <div className="mount-card" key={folder}>
          <button disabled={busy} aria-label={folder + ' Use folder'} onClick={() => useFolder(folder)}>
            <HardDrive />
            <span><strong>{folder}</strong><small>{counts.has(folder) ? trackCount(counts.get(folder)!) + ' in Library' : 'Stream on demand'}</small></span>
            <span className="use-folder">Use folder</span>
          </button>
          <button aria-label={'Explore ' + folder} data-tip="Choose subfolders, formats or versions"
            disabled={busy} onClick={() => explore(folder)}><Search />Explore</button>
        </div>)}
      </div>
      <p>Explore to pick specific tracks, or use the whole folder.</p>
    </>}
    <h3>{folders.length ? 'Other sources' : 'Choose a source'}</h3>
    <div className="source-choices">
      <button disabled={busy} onClick={chooseFolder}>
        <FolderOpen /><span><strong>Local or network folder</strong><small>Pick a folder or drag it onto the player</small></span><ChevronRight />
      </button>
      <button disabled={busy} onClick={drive}>
        <Cloud /><span><strong>Google Drive</strong><small>Browse your music folders and subfolders</small></span><ChevronRight />
      </button>
      <button disabled={busy} onClick={chooseFiles}>
        <FileMusic /><span><strong>Individual files</strong><small>Audio files, M3U or PLS playlists</small></span><ChevronRight />
      </button>
      {!!profile.tracks.length && <button disabled={busy} onClick={build}>
        <ListMusic /><span><strong>Build from library</strong><small>Filter by folder, filename or format</small></span><ChevronRight />
      </button>}
      <button onClick={online}><Radio /><span><strong>Radio &amp; streams</strong><small>Direct audio links and websites</small></span><ChevronRight /></button>
    </div>
    {!isLauncher && <p>Is Open disabled on your Mac? Try the <a href={launcherOrigin + '/?add=folder'} target="_blank" rel="noreferrer">running Mac launcher</a> or drag a folder from Finder.</p>}
  </div>
}
