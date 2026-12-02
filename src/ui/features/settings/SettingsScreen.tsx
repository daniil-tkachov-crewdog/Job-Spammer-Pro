// Settings screen: menu of settings sections (Workflow, ...). Opens the selected section in place.
import { useState } from 'react'
import { ChevronRight, Workflow } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import WorkflowSettings from './WorkflowSettings'

type View = 'menu' | 'workflow'

export default function SettingsScreen() {
  const [view, setView] = useState<View>('menu')

  if (view === 'workflow') return <WorkflowSettings onBack={() => setView('menu')} />

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader title="Settings" />
      <button
        type="button"
        onClick={() => setView('workflow')}
        className="flex h-12 w-full items-center gap-3 rounded-xl border border-border bg-surface px-4 text-left text-sm font-medium transition-colors hover:bg-surface-2"
      >
        <Workflow size={18} className="text-accent" />
        <span className="flex-1">Workflow</span>
        <ChevronRight size={16} className="text-muted" />
      </button>
    </div>
  )
}
