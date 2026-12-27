import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { backupLimit, exportProfile, importProfile } from './backup'
import type { Profile } from './model'

type Props = {
  profile: Profile
  profiles: Profile[]
  position: number
  restore: (name: string, copy: Profile) => void
}

export function ProfileBackup({ profile, profiles, position, restore }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [copy, setCopy] = useState<Profile>()
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const conflict = (name: string) => profiles.some(p => p.name.toLowerCase() === name.toLowerCase())
  function download() {
    setError('')
    try {
      const json = exportProfile(profile, position)
      const link = document.createElement('a')
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      link.href = url
      link.download = 'SignalCrate - ' + profile.name.replace(/[^\p{L}\p{N} ._-]/gu, '_') + '.json'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      setError('Could not create this backup. Check the 24 MiB limit or export playlists individually.')
    }
  }
  async function preview(file: File) {
    setError('')
    setBusy(true)
    try {
      if (file.size > backupLimit) throw new Error('Too large')
      const result = importProfile(await file.text())
      let name = result.name.slice(0, 40)
      for (let i = 1; conflict(name); i++) {
        const suffix = i === 1 ? ' copy' : ' copy ' + i
        name = result.name.slice(0, 40 - suffix.length).trimEnd() + suffix
      }
      setTitle(name)
      setCopy(result)
    } catch {
      setError('Choose a valid SignalCrate profile backup (.json) up to 24 MiB. No profiles changed.')
    } finally {
      setBusy(false)
    }
  }
  return <section className="profile-backup" data-preview={!!copy} aria-label="Profile backup">
    {copy ? <>
      <h3>Restore a copy</h3>
      <p><strong>{copy.name}</strong> · {copy.skin}</p>
      <div className="profile-counts">
        <span><b>{copy.tracks.length.toLocaleString()}</b>Tracks</span>
        <span><b>{copy.lists.length.toLocaleString()}</b>Playlists</span>
        <span><b>{copy.favorites.length.toLocaleString()}</b>Favorites</span>
      </div>
      <p>Your current profile stays active. Switch to the copy and reconnect your music when ready.</p>
      <form onSubmit={event => {
        event.preventDefault()
        if (title.trim() && !conflict(title.trim())) restore(title.trim(), copy)
      }}>
        <input autoFocus aria-label="Restored profile name" maxLength={40} value={title}
          onChange={event => setTitle(event.target.value)} />
        <button type="submit" disabled={!title.trim() || conflict(title.trim())} className="accent">Restore copy</button>
      </form>
      {conflict(title.trim()) && <p role="status">That name is already in use.</p>}
      <button className="outline" onClick={() => setCopy(undefined)}>Cancel restore</button>
    </> : <>
      <h3>Profile backup</h3>
      <p>Save playlists, favorites, queue, settings and relative filenames. Music files and folder access stay on this device.</p>
      <div className="backup-actions">
        <button className="outline" aria-label="Back up profile" onClick={download}><Download />Back up</button>
        <button className="outline" aria-label="Restore backup" disabled={busy}
          onClick={() => input.current?.click()}><Upload />{busy ? 'Reading…' : 'Restore'}</button>
      </div>
      <input ref={input} type="file" hidden accept=".json,application/json" aria-label="Profile backup file"
        onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void preview(file)
        }} />
      {error && <p role="alert">{error}</p>}
    </>}
  </section>
}
