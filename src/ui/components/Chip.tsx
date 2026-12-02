// Small removable tag (used for added company names).
import { X } from 'lucide-react'

interface Props {
  label: string
  onRemove?: () => void
}

export default function Chip({ label, onRemove }: Props) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 py-1 pr-1.5 pl-3 text-sm">
      {label}
      {onRemove && (
        <button onClick={onRemove} className="rounded-full p-0.5 text-muted hover:bg-surface hover:text-danger" aria-label={`Remove ${label}`}>
          <X size={14} />
        </button>
      )}
    </span>
  )
}
