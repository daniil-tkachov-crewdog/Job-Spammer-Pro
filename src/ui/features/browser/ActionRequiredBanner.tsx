// Yellow banner shown above the browser when the user must act (login, captcha). Placeholder for now.
import { AlertTriangle } from 'lucide-react'

export default function ActionRequiredBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-warning/40 bg-warning/15 px-4 py-2 text-sm text-warning">
      <AlertTriangle size={16} />
      <span className="flex-1">{message}</span>
      <span className="text-xs text-muted">Workflow paused until done</span>
    </div>
  )
}
