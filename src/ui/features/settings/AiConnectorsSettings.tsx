// AI connectors screen: OpenAI key name + API key, Save button and status dot.
// The key is stored encrypted by the core; the UI only sees a masked version.
import { useEffect, useState } from 'react'
import { ArrowLeft, Save } from 'lucide-react'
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
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (info && !keyName) setKeyName(info.keyName)
  }, [info?.keyName]) // prefill the name once it arrives from core

  const hasSavedKey = !!info?.maskedKey
  const changed = keyName.trim() !== info?.keyName
  const canSave = !saving && (apiKey.trim() !== '' || (hasSavedKey && changed))

  const save = async () => {
    setSaving(true)
    try {
      // Model and web search are no longer set here: keep whatever is stored.
      setInfo(await api.ai.save(keyName, apiKey, info?.model ?? '', info?.webSearch ?? true))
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

        <div className="flex justify-end">
          <Button icon={<Save size={16} />} disabled={!canSave} onClick={save} className="px-8">
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </section>
    </div>
  )
}
