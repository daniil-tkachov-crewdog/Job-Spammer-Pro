// Horizontal bottom navigation bar with an icon + label per screen.
import { Database, FileText, Globe, LayoutDashboard, ScrollText, Settings, User, type LucideIcon } from 'lucide-react'

export type ScreenId = 'dashboard' | 'logs' | 'browser' | 'cv' | 'database' | 'account' | 'settings'

const ITEMS: { id: ScreenId; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'logs', label: 'Logs', icon: ScrollText },
  { id: 'browser', label: 'Browser', icon: Globe },
  { id: 'cv', label: 'CV', icon: FileText },
  { id: 'database', label: 'Database', icon: Database },
  { id: 'account', label: 'Account', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings }
]

interface Props {
  active: ScreenId
  onChange: (id: ScreenId) => void
}

export default function BottomNav({ active, onChange }: Props) {
  return (
    <nav className="flex h-16 shrink-0 items-stretch justify-around border-t border-border bg-surface">
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const isActive = id === active
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            className={`flex flex-1 flex-col items-center justify-center gap-1 text-xs transition-colors ${
              isActive ? 'text-accent' : 'text-muted hover:text-text'
            }`}
          >
            <Icon size={20} strokeWidth={isActive ? 2.4 : 1.8} />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
