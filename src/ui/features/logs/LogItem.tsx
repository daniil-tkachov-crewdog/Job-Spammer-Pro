// One log row: time, colored type badge + icon, message and optional details.
import { AlertTriangle, Brain, Database, FileText, Info, Link2, Search, Sparkles, XCircle, type LucideIcon } from 'lucide-react'
import type { LogEntry, LogType } from '../../../shared/types'

const TYPE_STYLE: Record<LogType, { label: string; icon: LucideIcon; color: string }> = {
  system: { label: 'System', icon: Info, color: 'text-muted' },
  search: { label: 'Search', icon: Search, color: 'text-sky-400' },
  link: { label: 'Link', icon: Link2, color: 'text-indigo-400' },
  data: { label: 'Data', icon: Database, color: 'text-teal-400' },
  ai: { label: 'AI', icon: Sparkles, color: 'text-violet-400' },
  'ai-match': { label: 'AI match', icon: Brain, color: 'text-fuchsia-400' },
  cv: { label: 'CV used', icon: FileText, color: 'text-success' },
  'action-required': { label: 'Action required', icon: AlertTriangle, color: 'text-warning' },
  error: { label: 'Error', icon: XCircle, color: 'text-danger' }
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
          <span className={`text-xs font-semibold uppercase tracking-wide ${t.color}`}>{t.label}</span>
        </div>
        <p className="text-sm">{entry.message}</p>
        {entry.details && <p className="mt-0.5 whitespace-pre-line break-words text-xs text-muted">{entry.details}</p>}
      </div>
    </li>
  )
}
