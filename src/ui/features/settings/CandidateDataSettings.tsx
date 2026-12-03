// Pop-up content for the "Get candidate's data" step: choose which CV tab fields are used in CV generation.
import { useEffect, useState } from 'react'
import { Check, CheckCheck, Save } from 'lucide-react'
import Button from '../../components/Button'
import { api } from '../../hooks/useApi'
import { CANDIDATE_FIELD_OPTIONS } from '../../../shared/options'
import type { CandidateDataSettings as Settings, CandidateField } from '../../../shared/types'

export default function CandidateDataSettings({ onSaved }: { onSaved: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.workflowSettings.loadCandidateData().then(setSettings)
  }, [])

  if (!settings) return <p className="text-sm text-muted">Loading…</p>

  const toggle = (f: CandidateField) => setSettings({ ...settings, [f]: !settings[f] })
  const selectAll = () => setSettings(Object.fromEntries(CANDIDATE_FIELD_OPTIONS.map((o) => [o.value, true])) as Settings)
  const allOn = CANDIDATE_FIELD_OPTIONS.every((o) => settings[o.value])

  const save = async () => {
    setSaving(true)
    try {
      await api.workflowSettings.saveCandidateData(settings)
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Ticked fields from the CV tab are used to generate your CV.</p>

      <div>
        <Button variant="secondary" icon={<CheckCheck size={16} />} onClick={selectAll} disabled={allOn}>
          Include All
        </Button>
      </div>

      <ul className="flex flex-col gap-1">
        {CANDIDATE_FIELD_OPTIONS.map((o) => {
          const on = settings[o.value]
          return (
            <li key={o.value}>
              <button
                type="button"
                onClick={() => toggle(o.value)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2"
                aria-pressed={on}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    on ? 'border-accent bg-accent text-white' : 'border-border'
                  }`}
                >
                  {on && <Check size={12} />}
                </span>
                {o.label}
              </button>
            </li>
          )
        })}
      </ul>

      <div className="flex justify-end">
        <Button icon={<Save size={16} />} onClick={save} disabled={saving} className="px-8">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
