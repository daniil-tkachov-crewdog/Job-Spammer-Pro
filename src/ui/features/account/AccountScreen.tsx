// Account screen: menu of account sections (Personal Information, ...). Opens the selected section in place.
import { useState } from 'react'
import { ChevronRight, UserRound, type LucideIcon } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import PersonalInfoScreen from './PersonalInfoScreen'

type View = 'menu' | 'personal'

const MENU: { view: Exclude<View, 'menu'>; label: string; icon: LucideIcon }[] = [
  { view: 'personal', label: 'Personal Information', icon: UserRound }
]

export default function AccountScreen() {
  const [view, setView] = useState<View>('menu')

  if (view === 'personal') return <PersonalInfoScreen onBack={() => setView('menu')} />

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader title="Account" />
      <div className="flex flex-col gap-3">
        {MENU.map(({ view: v, label, icon: Icon }) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className="flex h-12 w-full items-center gap-3 rounded-xl border border-border bg-surface px-4 text-left text-sm font-medium transition-colors hover:bg-surface-2"
          >
            <Icon size={18} className="text-accent" />
            <span className="flex-1">{label}</span>
            <ChevronRight size={16} className="text-muted" />
          </button>
        ))}
      </div>
    </div>
  )
}
