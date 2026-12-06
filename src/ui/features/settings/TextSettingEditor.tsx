// Editable text setting of a workflow step (e.g. Google search query, AI prompt) with a Save button.
// `code` shows the text in a monospace code-style box. `aiOptions` adds a model chooser and a web search tickbox.
import { useEffect, useState } from 'react'
import { Check, Save } from 'lucide-react'
import Button from '../../components/Button'
import { api, useAiConnector } from '../../hooks/useApi'
import type { AiModelSettings, WorkflowTextSetting } from '../../../shared/types'

const INPUT = 'h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent'

interface Props {
  setting: WorkflowTextSetting
  label: string
  hint?: string
  placeholder?: string
  rows?: number
  code?: boolean
  aiOptions?: boolean
  onSaved?: () => void
}

export default function TextSettingEditor({ setting, label, hint, placeholder, rows = 4, code, aiOptions, onSaved }: Props) {
  const [ai] = useAiConnector()
  const [saved, setSaved] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [savedOpts, setSavedOpts] = useState<AiModelSettings | null>(null)
  const [opts, setOpts] = useState<AiModelSettings>({ model: '', webSearch: null })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.workflowSettings.loadText(setting).then((v) => {
      setSaved(v)
      setValue(v)
    })
    if (aiOptions)
      api.workflowSettings.loadAiOptions(setting).then((o) => {
        setSavedOpts(o)
        setOpts(o)
      })
  }, [setting, aiOptions])

  const optsChanged = !!aiOptions && !!savedOpts && (opts.model !== savedOpts.model || opts.webSearch !== savedOpts.webSearch)
  const models = ai?.models ?? []
  const modelOptions = opts.model && !models.includes(opts.model) ? [opts.model, ...models] : models
  const webSearch = opts.webSearch ?? ai?.webSearch ?? false

  const save = async () => {
    setSaving(true)
    try {
      if (value !== saved) await api.workflowSettings.saveText(setting, value)
      if (optsChanged) {
        await api.workflowSettings.saveAiOptions(setting, opts)
        setSavedOpts(opts)
      }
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
      {aiOptions && (
        <>
          <label className="mt-3 flex flex-col gap-1.5">
            <span className="text-sm text-muted">Choose the model</span>
            <select value={opts.model} onChange={(e) => setOpts({ ...opts, model: e.target.value })} className={INPUT}>
              <option value="">{ai?.model ? `AI connectors default (${ai.model})` : 'AI connectors default'}</option>
              {modelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={webSearch} onChange={(e) => setOpts({ ...opts, webSearch: e.target.checked })} className="sr-only" />
            <span className={`flex h-4 w-4 items-center justify-center rounded border ${webSearch ? 'border-accent bg-accent' : 'border-border'}`}>
              {webSearch && <Check size={12} />}
            </span>
            Enable web search
          </label>
        </>
      )}
      <div className="mt-1 flex justify-end">
        <Button icon={<Save size={16} />} onClick={save} disabled={saving || saved === null || (value === saved && !optsChanged)}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
