import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Bookmark, Check, CircleStop, ExternalLink, FileMusic, Globe, Pencil,
  Play, Radio, RadioTower, Trash2, X } from 'lucide-react'
import { rainwave, rainwaveLink } from './rainwave'
import { bookmarks, canBookmark, listLimit, makeStation, onlineAddress, previewStationList, stationLimit,
  stationList, stationListURL, webGuides, website, type OnlineDraft,
  type Station, type OnlineKind } from './online'
import type { Profile } from './model'
import type { Broadcast } from './Tuner'
import type { UpdateProfile } from './playback'
import { Jacket } from './Jacket'

const kinds = {
  radio: { label: 'Live radio', icon: RadioTower, placeholder: 'https://station.example/live' },
  audio: { label: 'Audio file', icon: FileMusic, placeholder: 'https://host.example/track.mp3' },
  site: { label: 'Website', icon: Globe, placeholder: 'https://music.example/' }
}

export function OnlinePanel({ profile, update, active, play, stop, draft }: {
  draft?: OnlineDraft
  profile: Profile; update: UpdateProfile; active?: Broadcast
  play: (station: Station) => void; stop: () => void
}) {
  const initial = draft ? draft.link : active?.item
  const [kind, setKind] = useState<OnlineKind>(initial?.kind ?? 'radio')
  const [input, setInput] = useState(initial?.url ?? '')
  const [name, setName] = useState(draft ? '' : initial?.name ?? '')
  const [feedback, setFeedback] = useState('')
  const [preview, setPreview] = useState<OnlineDraft['preview']>(draft?.preview)
  const [remove, setRemove] = useState('')
  const [filter, setFilter] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const reading = useRef<AbortController | undefined>(undefined)
  const [fetching, setFetching] = useState(false)
  const [problem, setProblem] = useState(draft?.problem ?? '')
  const [editing, setEditing] = useState('')
  const url = onlineAddress(input)
  const list = url && kind !== 'site' && stationListURL(url)
  const item = makeStation(kind, input, name)
  const saved = profile.stations.find(s => s.url === item?.url)
  const savedRadio = profile.stations.some(s => s.url === rainwave.url && s.kind === 'radio')
  const currentRadio = active?.item.url === rainwave.url && active.live
  const unchanged = saved && saved.kind === item?.kind && saved.name === item.name
  const moved = editing && editing !== item?.url
  const limit = !saved && !editing && profile.stations.length >= stationLimit
  const valid = item && !list
  const warning = problem || (input.trim() && !url ? 'Use an HTTPS address without a login or password.'
    : list ? ''
    : moved && saved ? 'This address is already saved. Edit it from the list below.'
    : item && !canBookmark(item) ? 'Use once only. Links with a query or fragment cannot be saved.'
    : limit ? 'Remove a saved address to add another.' : '')

  useEffect(() => () => reading.current?.abort(), [])
  function cancelRead() {
    reading.current?.abort()
    reading.current = undefined
    setFetching(false)
    setProblem('')
    setFeedback('')
  }
  function edit(station?: Station, saved = false) {
    cancelRead()
    setEditing(saved && station ? station.url : '')
    setKind(station?.kind ?? 'radio')
    setInput(station?.url ?? '')
    setName(station?.name ?? '')
    setFilter('')
    setRemove('')
    setPreview(undefined)
    field.current?.focus()
    field.current?.scrollIntoView({ block: 'center' })
  }
  async function read(file?: File) {
    cancelRead()
    setPreview(undefined)
    const controller = new AbortController()
    reading.current = controller
    setFetching(true)
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    try {
      if (file && file.size > listLimit) throw new Error('Choose a station list up to 256 KiB.')
      const result = file ? stationList(await file.text()) : await previewStationList(input, controller.signal)
      if (reading.current === controller) setPreview(result)
    } catch (error) {
      if (reading.current !== controller) return
      setProblem(controller.signal.aborted ? 'Preview timed out. Try a downloaded station list.'
        : error instanceof TypeError ? 'The host blocked this preview or could not be reached. Open a downloaded M3U or PLS file.'
        : error instanceof Error ? error.message : 'Could not read the station list.')
    } finally {
      window.clearTimeout(timeout)
      if (reading.current === controller) {
        reading.current = undefined
        setFetching(false)
      }
    }
  }
  const visible = profile.stations.filter(s => (s.name + ' ' + s.url).toLowerCase().includes(filter.trim().toLowerCase()))
  return <div className="online-panel">
    {!currentRadio && <div className="rainwave-card">
      <Jacket slot={5} />
      <div><small><RadioTower />Rainwave · Live</small><strong>{rainwave.name}</strong></div>
      <button aria-label={savedRadio ? 'OC ReMix Radio saved' : 'Save OC ReMix Radio'}
        data-tip={savedRadio ? 'Saved in this profile' : 'Save station'} disabled={savedRadio || profile.stations.length >= stationLimit}
        onClick={() => update(p => ({ ...p, stations: bookmarks([rainwave, ...p.stations]) }))}>
        {savedRadio ? <Check /> : <Bookmark />}
      </button>
      <button className="accent" aria-label="Play OC ReMix Radio" onClick={() => play(rainwave)}><Play fill="currentColor" />Play</button>
    </div>}
    {active && <div className="active-channel">
      <Radio /><div><strong>{active.item.name}</strong><small>{
        active.problem || (active.status === 'paused' ? 'Paused' : active.status === 'waiting' ? 'Buffering…'
          : active.status === 'connecting' ? 'Connecting…' : currentRadio && active.track.title !== active.item.name
          ? active.track.title + (active.track.artist ? ' · ' + active.track.artist : '')
          : active.direct ? 'Direct playback · EQ and meters unavailable' : 'Connected · Effects available')
      }</small></div>
      <button className="outline" onClick={stop}><CircleStop />Return</button>
    </div>}
    <div role="group" className="link-kinds" aria-label="Link type">
      {(Object.keys(kinds) as OnlineKind[]).map(key => {
        const Icon = kinds[key].icon
        return <button key={key} aria-pressed={key === kind} onClick={() => { cancelRead(); setKind(key) }}>
          <Icon />{kinds[key].label}</button>
      })}
    </div>
    <form noValidate className="link-form" onSubmit={e => {
      e.preventDefault()
      if (fetching) cancelRead()
      else if (list) void read()
      else if (valid && kind !== 'site') play(item)
    }}>
      <div className="link-address">
        <input ref={field} data-focus aria-label="Stream or website address" placeholder={kinds[kind].placeholder}
          onKeyDown={event => {
            if (kind === 'site' && event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.querySelector('a')?.click()
            }
          }}
          type="url" value={input} maxLength={4096} autoComplete="off" spellCheck={false}
          onChange={e => {
            const address = e.target.value
            cancelRead()
            setInput(address)
            setPreview(undefined)
            if (!editing && (input === active?.item.url || !address)) setName('')
            const target = onlineAddress(address)
            if (target && rainwaveLink(target)) setKind('radio')
            else if (target && website(target)) setKind('site')
            else if (target && stationListURL(target)) setKind('radio')
          }} />
        {!!(input || name || editing) && <button type="button" aria-label="Clear address" onClick={() => edit()}><X /></button>}
      </div>
      <div>
        {list ? <>
          <span className="list-host">{url.hostname}</span>
          <button className="accent" type="submit"><FileMusic />{fetching ? 'Cancel' : 'Preview'}</button>
        </> : <>
          <input aria-label="Station or link name" placeholder="Name (optional)" value={name} maxLength={90}
            onChange={e => { setName(e.target.value); setFeedback('') }} />
          <button className="outline" type="button" disabled={!valid || !canBookmark(item) || !!warning || !!unchanged}
            onClick={() => {
              if (!item) return
              update(p => ({ ...p, stations: bookmarks([item, ...p.stations.filter(s => s.url !== editing)]) }))
              setFilter('')
              setEditing('')
              setFeedback(saved || editing ? 'Updated saved address.' : 'Saved in this profile on this device.')
            }}>
            {unchanged ? <Check /> : <Bookmark />}{unchanged ? 'Saved' : saved || editing ? 'Update' : 'Save'}
          </button>
          {kind === 'site' && item ? <a className="accent" href={item.url} target="_blank" rel="noreferrer">
            Open <ExternalLink /></a> :
            <button className="accent" disabled={!valid} type="submit">
              {kind === 'site' ? <ExternalLink /> : <Play fill="currentColor" />}{kind === 'site' ? 'Open' : 'Play'}
            </button>}
        </>}
      </div>
    </form>
    <p role="status" className={warning ? 'link-hint warning' : 'link-hint'}>{warning || feedback ||
      (fetching ? 'Reading station list…'
        : list ? 'Preview reads only this list (up to 256 KiB). It won’t connect to the stations.'
        : item?.url === rainwave.url && kind === 'radio' ? 'OC ReMix Radio · Play the live Rainwave broadcast here.'
        : kind === 'site' ? 'Open sites with their own player in a new tab. Bookmarks stay on this device.'
        : kind === 'audio' ? 'Use a direct audio link you have permission to play. Seeking depends on the host.'
        : 'Paste a station or M3U / PLS link. Pause disconnects and Play rejoins live.')}</p>
    <input hidden ref={upload} type="file" accept=".m3u,.m3u8,.pls" onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (file) void read(file)
    }} />
    <div className="station-heading">
      <h3>{preview ? 'Choose a link' : 'Saved here'} <small>{(preview?.stations ?? profile.stations).length}</small></h3>
      {preview ? <button aria-label="Close station preview" onClick={() => setPreview(undefined)}><X /></button>
        : <button className="outline" onClick={() => upload.current?.click()}><FileMusic />Open M3U or PLS</button>}
    </div>
    {preview && <p className="link-hint">Select an entry to review it before playing or saving.
      {preview.skipped ? ' Skipped ' + preview.skipped + ' unsupported, duplicate or excess entries.' : ''}</p>}
    {!preview && profile.stations.length > 5 && <input className="station-filter" placeholder="Search saved links" aria-label="Search saved links"
      value={filter} onChange={e => setFilter(e.target.value)} />}
    <div className="station-list">
      {(preview?.stations ?? visible).map(s => {
        const Icon = kinds[s.kind].icon
        const title = <><Jacket path={s.name} /><span><strong>{s.name}</strong><small>
          <Icon />{kinds[s.kind].label} · {new URL(s.url).host}</small></span></>
        return <div className="station" key={s.url} data-current={s.url === active?.item.url}>
          {preview ? <button onClick={() => edit(s)}>{title}</button>
            : s.kind === 'site'
              ? <a href={s.url} rel="noreferrer" target="_blank" aria-label={'Open ' + s.name}>{title}<ArrowUpRight /></a>
              : <button aria-label={(s.url === rainwave.url && !currentRadio ? 'Play saved ' : 'Play ') + s.name} onClick={() => play(s)}>{title}<Play fill="currentColor" /></button>}
          {!preview && (remove === s.url ? <>
            <button className="danger" aria-label={'Confirm removal of ' + s.name} onClick={() => {
              update(p => ({ ...p, stations: p.stations.filter(x => x.url !== s.url) }))
              if (editing === s.url) edit()
              setRemove('')
              setFeedback('Removed saved address.')
              setFilter('')
            }}>Remove</button>
            <button aria-label="Cancel removal" onClick={() => setRemove('')}><X /></button>
          </> : <>
            <button data-tip="Edit" aria-label={'Edit ' + s.name} onClick={() => edit(s, true)}><Pencil /></button>
            <button data-tip="Remove" aria-label={'Remove ' + s.name} onClick={() => setRemove(s.url)}><Trash2 /></button>
          </>)}
        </div>
      })}
      {!preview && !visible.length && <p className="link-hint">{profile.stations.length ? 'No matching saved links.' :
        'Save a station, track or website to find it here.'}</p>}
    </div>
    <h3>Websites</h3>
    <div className="radio-guides">
      {webGuides.map(guide => <a key={guide.url} href={guide.url} target="_blank" rel="noreferrer">
        <Jacket slot={guide.slot} /><strong>{guide.title}</strong><span>{guide.label} <ArrowUpRight /></span>
      </a>)}
    </div>
    <p className="link-hint">Play, Preview and Open connect to the host you choose. Some hosts allow basic playback only.
      Save public links only. Station addresses stay out of backups.</p>
  </div>
}
