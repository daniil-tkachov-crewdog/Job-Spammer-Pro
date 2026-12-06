// One log row: time, colored type badge + icon, message, optional details and — for timed tasks — a live duration.
import { useEffect, useState } from 'react'
import { AlertTriangle, Brain, Timer, Database, FileText, Info, Link2, MousePointerClick, Search, Sparkles, XCircle, type LucideIcon } from 'lucide-react'
import type { LogEntry, LogType, TaskOutcome } from '../../../shared/types'

const TYPE_STYLE: Record<LogType, { label: string; icon: LucideIcon; color: string }> = {
  system: { label: 'System', icon: Info, color: 'text-muted' },
  search: { label: 'Search', icon: Search, color: 'text-sky-400' },
  link: { label: 'Link', icon: Link2, color: 'text-indigo-400' },
  data: { label: 'Data', icon: Database, color: 'text-teal-400' },
  ai: { label: 'AI', icon: Sparkles, color: 'text-violet-400' },
  'ai-match': { label: 'AI match', icon: Brain, color: 'text-fuchsia-400' },
  cv: { label: 'CV used', icon: FileText, color: 'text-success' },
  'action-required': { label: 'Action required', icon: AlertTriangle, color: 'text-warning' },
  apply: { label: 'Apply', icon: MousePointerClick, color: 'text-orange-400' },
  error: { label: 'Error', icon: XCircle, color: 'text-danger' }
}

const OUTCOME: Record<TaskOutcome, { label: string; color: string }> = {
  done: { label: 'took', color: 'text-success' },
  failed: { label: 'failed after', color: 'text-danger' },
  stopped: { label: 'stopped after', color: 'text-muted' },
  interrupted: { label: 'interrupted', color: 'text-muted' }
}

function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

/** Live "12s" counter while the task runs; final duration once it ends. */
function Duration({ entry }: { entry: LogEntry }) {
  const running = !entry.endedAt && !entry.outcome
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [running])

  if (!entry.startedAt) return null
  if (running) {
    return (
      <span className="flex shrink-0 items-center gap-1 font-mono text-xs text-accent">
        <Timer size={14} className="animate-pulse" />
        {formatDuration(now - entry.startedAt)}
      </span>
    )
  }
  const o = OUTCOME[entry.outcome ?? 'done']
  return (
    <span className={`flex shrink-0 items-center gap-1 font-mono text-xs ${o.color}`}>
      <Timer size={14} />
      {o.label}
      {entry.endedAt ? ` ${formatDuration(entry.endedAt - entry.startedAt)}` : ''}
    </span>
  )
}

/** Details text; a cut preview gets "Show more", which loads the full text from disk. */
function Details({ entry }: { entry: LogEntry }) {
  const [full, setFull] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  if (!entry.details) return null
  const toggle = async () => {
    if (!open && full === null) setFull(await window.api.logs.details(entry.id))
    setOpen(!open)
  }
  return (
    <>
      <p className="mt-0.5 whitespace-pre-line break-words text-xs text-muted">
        {open && full !== null ? full : entry.details}
        {entry.detailsTruncated && !open && '…'}
      </p>
      {entry.detailsTruncated && (
        <button type="button" onClick={toggle} className="mt-1 text-xs text-accent hover:underline">
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </>
  )
}

export default function LogItem({ entry }: { entry: LogEntry }) {
  const t = TYPE_STYLE[entry.type]
  const Icon = t.icon
  const box =
    entry.type === 'action-required'
      ? 'border-warning/50 bg-warning/10'
      : entry.type === 'error'
        ? 'border-danger/50 bg-danger/10'
        : 'border-border bg-surface'

  return (
    <li className={`flex gap-4 rounded-lg border p-3 ${box}`}>
      <time className="w-24 shrink-0 whitespace-nowrap pt-0.5 font-mono text-xs text-muted">
        {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      </time>
      <Icon size={18} className={`mt-0.5 shrink-0 ${t.color}`} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`flex-1 text-xs font-semibold uppercase tracking-wide ${t.color}`}>{t.label}</span>
          <Duration entry={entry} />
        </div>
        <p className="text-sm">{entry.message}</p>
        <Details entry={entry} />
      </div>
    </li>
  )
}
