// Settings screen: menu of settings sections (Workflow, AI connectors, Email Connector). Opens the selected section in place.
import { useState } from 'react'
import { ChevronRight, Mail, Plug, Workflow, type LucideIcon } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import WorkflowSettings from './WorkflowSettings'
import AiConnectorsSettings from './AiConnectorsSettings'
import EmailConnectorSettings from './EmailConnectorSettings'

type View = 'menu' | 'workflow' | 'ai' | 'email'

const MENU: { view: Exclude<View, 'menu'>; label: string; icon: LucideIcon }[] = [
  { view: 'workflow', label: 'Workflow', icon: Workflow },
  { view: 'ai', label: 'AI connectors', icon: Plug },
  { view: 'email', label: 'Email Connector', icon: Mail }
]

export default function SettingsScreen() {
  const [view, setView] = useState<View>('menu')

  if (view === 'workflow') return <WorkflowSettings onBack={() => setView('menu')} />
  if (view === 'ai') return <AiConnectorsSettings onBack={() => setView('menu')} />
  if (view === 'email') return <EmailConnectorSettings onBack={() => setView('menu')} />

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader title="Settings" />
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
