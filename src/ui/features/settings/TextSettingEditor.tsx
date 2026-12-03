// Editable text setting of a workflow step (e.g. Google search query, AI prompt) with a Save button.
// `code` shows the text in a monospace code-style box.
import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import Button from '../../components/Button'
import { api } from '../../hooks/useApi'
import type { WorkflowTextSetting } from '../../../shared/types'

interface Props {
  setting: WorkflowTextSetting
  label: string
  hint?: string
  placeholder?: string
  rows?: number
  code?: boolean
  onSaved?: () => void
}

export default function TextSettingEditor({ setting, label, hint, placeholder, rows = 4, code, onSaved }: Props) {
  const [saved, setSaved] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.workflowSettings.loadText(setting).then((v) => {
      setSaved(v)
      setValue(v)
    })
  }, [setting])

  const save = async () => {
    setSaving(true)
    try {
      await api.workflowSettings.saveText(setting, value)
      setSaved(value)
      onSaved?.()
    } finally {
      setSaving(false)
    }
  }

  const style = code
    ? 'bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed'
    : 'bg-surface-2 px-3 py-2 text-sm'

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">{label}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={rows}
        spellCheck={!code}
        placeholder={placeholder}
        disabled={saved === null}
        className={`resize-y rounded-lg border border-border text-text outline-none focus:border-accent ${style}`}
      />
      <div className="mt-1 flex justify-end">
        <Button icon={<Save size={16} />} onClick={save} disabled={saving || saved === null || value === saved}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
