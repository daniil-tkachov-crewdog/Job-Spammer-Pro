// Pop-up content for the "Fill up the forms" step: choose which Personal Information fields are used to fill application forms.
import { useEffect, useState } from 'react'
import { Check, CheckCheck, Save } from 'lucide-react'
import Button from '../../components/Button'
import { api } from '../../hooks/useApi'
import { FORM_FIELD_OPTIONS } from '../../../shared/options'
import type { FormFieldsSettings as Settings, FormField } from '../../../shared/types'

export default function FormFieldsSettings({ onSaved }: { onSaved: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.workflowSettings.loadFormFields().then(setSettings)
  }, [])

  if (!settings) return <p className="text-sm text-muted">Loading…</p>

  const toggle = (f: FormField) => setSettings({ ...settings, [f]: !settings[f] })
  const selectAll = () => setSettings(Object.fromEntries(FORM_FIELD_OPTIONS.map((o) => [o.value, true])) as Settings)
  const allOn = FORM_FIELD_OPTIONS.every((o) => settings[o.value])

  const save = async () => {
    setSaving(true)
    try {
      await api.workflowSettings.saveFormFields(settings)
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Ticked fields from Account → Personal Information are used to fill application forms.</p>

      <div>
        <Button variant="secondary" icon={<CheckCheck size={16} />} onClick={selectAll} disabled={allOn}>
          Include All
        </Button>
      </div>

      <ul className="flex flex-col gap-1">
        {FORM_FIELD_OPTIONS.map((o) => {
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
