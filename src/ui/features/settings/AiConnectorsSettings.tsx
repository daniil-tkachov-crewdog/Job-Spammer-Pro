// AI connectors screen: OpenAI key name + API key, model picker (loaded once the key connects), web search toggle,
// Save button and status dot.
// The key is stored encrypted by the core; the UI only sees a masked version.
import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Save } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import Button from '../../components/Button'
import TextField from '../../components/TextField'
import { api, useAiConnector } from '../../hooks/useApi'
import type { AiConnectionStatus } from '../../../shared/types'

const STATUS: Record<AiConnectionStatus, { label: string; dot: string }> = {
  missing: { label: 'Not connected', dot: 'bg-danger' },
  invalid: { label: 'Invalid key', dot: 'bg-danger' },
  checking: { label: 'Checking…', dot: 'bg-warning animate-pulse' },
  unverified: { label: 'Not verified', dot: 'bg-warning' },
  connected: { label: 'Connected', dot: 'bg-success' }
}

export default function AiConnectorsSettings({ onBack }: { onBack: () => void }) {
  const [info, setInfo] = useAiConnector()
  const [keyName, setKeyName] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState('')
  const [webSearch, setWebSearch] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (info && !keyName) setKeyName(info.keyName)
  }, [info?.keyName]) // prefill the name once it arrives from core

  useEffect(() => {
    if (info && !model) setModel(info.model)
  }, [info?.model]) // prefill the saved model once it arrives from core

  useEffect(() => {
    if (info) setWebSearch(info.webSearch)
  }, [info?.webSearch])

  const hasSavedKey = !!info?.maskedKey
  const changed = keyName.trim() !== info?.keyName || model !== info?.model || webSearch !== info?.webSearch
  const canSave = !saving && (apiKey.trim() !== '' || (hasSavedKey && changed))
  const models = info?.models ?? []
  // Keep the saved model visible even if it is not in the loaded list.
  const modelOptions = model && !models.includes(model) ? [model, ...models] : models

  const save = async () => {
    setSaving(true)
    try {
      setInfo(await api.ai.save(keyName, apiKey, model, webSearch))
      setApiKey('')
    } finally {
      setSaving(false)
    }
  }

  const s = STATUS[info?.status ?? 'missing']

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader
        title="AI connectors"
        subtitle="Your OpenAI API key is used for every AI task in the app."
        right={
          <Button variant="secondary" icon={<ArrowLeft size={16} />} onClick={onBack}>
            Back
          </Button>
        }
      />

      <section className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">OpenAI</h2>
          <span className="flex items-center gap-2 text-sm text-muted" title={info?.message}>
            <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
            {s.label}
          </span>
        </div>

        <TextField label="Key name" value={keyName} onChange={setKeyName} placeholder="e.g. My OpenAI key" />
        <TextField
          label="API key"
          required
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={setApiKey}
          placeholder={hasSavedKey ? `Saved: ${info?.maskedKey} — paste a new key to replace` : 'sk-...'}
        />
        {info?.message && <p className="text-xs text-muted">{info.message}</p>}

        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">
            AI model <span className="text-danger">*</span>
          </span>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            disabled={modelOptions.length === 0}
            className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent disabled:opacity-50"
          >
            <option value="">
              {modelOptions.length ? 'Select a model' : info?.status === 'checking' ? 'Loading models…' : 'Connect a key to load models'}
            </option>
            {modelOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={webSearch} onChange={(e) => setWebSearch(e.target.checked)} className="sr-only" />
          <span className={`flex h-4 w-4 items-center justify-center rounded border ${webSearch ? 'border-accent bg-accent' : 'border-border'}`}>
            {webSearch && <Check size={12} />}
          </span>
          Enable Web Search
        </label>

        <div className="flex justify-end">
          <Button icon={<Save size={16} />} disabled={!canSave} onClick={save} className="px-8">
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </section>
    </div>
  )
}
