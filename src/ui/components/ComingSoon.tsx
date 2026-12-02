// Placeholder for screens that are not built yet.
import type { LucideIcon } from 'lucide-react'

interface Props {
  title: string
  icon: LucideIcon
}

export default function ComingSoon({ title, icon: Icon }: Props) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
      <Icon size={48} strokeWidth={1.4} />
      <h1 className="text-xl font-semibold text-text">{title}</h1>
      <p className="text-sm">Coming soon</p>
    </div>
  )
}
