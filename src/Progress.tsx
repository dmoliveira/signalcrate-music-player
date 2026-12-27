import { Radio, CircleStop } from 'lucide-react'
import { Timeline } from './Display'
import { formatTime, type Profile } from './model'
import type { UpdateProfile, usePlayback } from './playback'

export function Progress({ profile, playback, update }: {
  profile: Profile; playback: ReturnType<typeof usePlayback>; update: UpdateProfile
}) {
  const { track, region, buffered, peaks, position, duration, seek, online } = playback
  const toggle = profile.remainingTime ? 'Show total duration' : 'Show time remaining'
  return <div className="progress">
    <time>{formatTime(position)}</time>
    {online?.live ? <span className="live-progress" data-status={online.status}>
      <i /><strong><Radio />{({ playing: 'Live', connecting: 'Tuning in', waiting: 'Buffering',
        paused: 'Paused', error: 'Offline' })[online.status]}</strong><i />
    </span> : <>
      <Timeline key={track?.id} region={region} buffered={buffered} peaks={peaks} position={position}
        duration={duration} seek={seek} skin={profile.skin} />
      <button className="time-mode" aria-label={toggle} data-tip={toggle} disabled={!duration}
        onClick={() => update({ remainingTime: !profile.remainingTime })}>
        <time>{profile.remainingTime && duration ? '−' + formatTime(Math.ceil(duration - position)) : formatTime(duration || undefined)}</time>
      </button>
    </>}
    {online && <button className="stop-online" data-tip="Return to local music" aria-label="Return to local music"
      onClick={playback.leaveOnline}><CircleStop /></button>}
  </div>
}
