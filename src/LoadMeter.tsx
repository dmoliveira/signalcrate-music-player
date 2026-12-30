import { useEffect, useState, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { progressText, type Reading } from './loading'
import './loading.css'

export function LoadMeter({ task, children, delayed = false }: {
  task: Reading; children?: ReactNode; delayed?: boolean
}) {
  const [started] = useState(Date.now)
  const [now, setNow] = useState(started)
  useEffect(() => {
    const first = window.setTimeout(() => setNow(Date.now()), 400)
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [])
  if (delayed && now - started < 350) return null
  const { percent, time } = progressText(task, Date.now() - (task.started ?? started))
  const parts = task.item?.split('/') ?? []
  const shortName = parts.pop()
  return <section className="load-meter">
    <div>
      <LoaderCircle aria-hidden="true" />
      <div className="load-name"><strong>{task.label}</strong>
        {task.item && <span title={task.item}>{shortName}</span>}
      </div>
      {percent !== undefined && <b>{percent}%</b>}
      {children}
    </div>
    <div className="load-track" role="progressbar" aria-label={task.label}
      aria-valuenow={percent} aria-valuetext={[task.item, task.detail, percent === undefined ? undefined : percent + '%', time].filter(Boolean).join(' · ')}>
      <i style={percent === undefined ? undefined : { width: percent + '%' }} />
    </div>
    <div className="load-detail"><span>{task.detail || parts.join(' / ')}</span><time>{time}</time></div>
  </section>
}
