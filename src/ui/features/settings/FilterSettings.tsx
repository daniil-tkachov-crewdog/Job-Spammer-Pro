// Pop-up content for the Scripted search step "Filter out potential job adverts", one block per inner step:
// 1. Collect URLs, 2. AI check, 3. Read each page, 4. Decide whether to keep each page (AI).
import { useEffect, useState, type ReactNode } from 'react'
import { Check, Save } from 'lucide-react'
import Button from '../../components/Button'
import { api, useAiConnector } from '../../hooks/useApi'
import type { AiCallSettings, FilterStepSettings } from '../../../shared/types'

const INPUT = 'h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent'

/** "?" icon that shows `text` on hover. */
function Help({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex">
      <span className="flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-border text-[10px] text-muted">?</span>
      <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-2 hidden w-64 -translate-x-1/2 rounded-lg border border-border bg-surface-2 p-2 text-xs font-normal normal-case tracking-normal text-text shadow-lg group-hover:block">
        {text}
      </span>
    </span>
  )
}

function InnerStep({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface-2/40 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border text-xs text-muted">{index}</span>
        {title}
      </h3>
      {children}
    </div>
  )
}

function NumberField({ label, help, value, onChange }: { label: string; help?: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center gap-2 text-sm text-muted">
        {label}
        {help && <Help text={help} />}
      </span>
      <input type="number" min={1} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />
    </label>
  )
}

/** Prompt + model chooser + web search tickbox of one AI call. */
function AiCallFields({ value, onChange, hint, models, defaultModel }: {
  value: AiCallSettings
  onChange: (v: AiCallSettings) => void
  hint: string
  models: string[]
  defaultModel: string
}) {
  const options = value.model && !models.includes(value.model) ? [value.model, ...models] : models
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">AI prompt</span>
        <span className="text-xs text-muted">{hint}</span>
        <textarea
          value={value.prompt}
          onChange={(e) => onChange({ ...value, prompt: e.target.value })}
          rows={10}
          className="resize-y rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-accent"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">Choose the model</span>
        <select value={value.model} onChange={(e) => onChange({ ...value, model: e.target.value })} className={INPUT}>
          <option value="">{defaultModel ? `AI connectors default (${defaultModel})` : 'AI connectors default'}</option>
          {options.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={value.webSearch} onChange={(e) => onChange({ ...value, webSearch: e.target.checked })} className="sr-only" />
        <span className={`flex h-4 w-4 items-center justify-center rounded border ${value.webSearch ? 'border-accent bg-accent' : 'border-border'}`}>
          {value.webSearch && <Check size={12} />}
        </span>
        Enable web search
      </label>
    </>
  )
}

export default function FilterSettings({ onSaved }: { onSaved: () => void }) {
  const [ai] = useAiConnector()
  const [settings, setSettings] = useState<FilterStepSettings | null>(null)
  // Number fields are kept as typed text until saved.
  const [maxUrls, setMaxUrls] = useState('')
  const [timeoutSec, setTimeoutSec] = useState('')
  const [concurrency, setConcurrency] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.workflowSettings.loadFilter().then((s) => {
      setSettings(s)
      setMaxUrls(String(s.maxUrls))
      setTimeoutSec(String(s.timeoutSec))
      setConcurrency(String(s.concurrency))
    })
  }, [])

  if (!settings) return <p className="text-sm text-muted">Loading…</p>

  const num = (v: string): number => (/^\d+$/.test(v.trim()) ? Number(v) : NaN)
  const valid = [maxUrls, timeoutSec, concurrency].every((v) => num(v) >= 1)
  const models = ai?.models ?? []
  const defaultModel = ai?.model ?? ''

  const save = async () => {
    setSaving(true)
    try {
      await api.workflowSettings.saveFilter({ ...settings, maxUrls: num(maxUrls), timeoutSec: num(timeoutSec), concurrency: num(concurrency) })
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <InnerStep index={1} title="Collect URLs">
        <NumberField
          label="Collect URLs per company"
          help="The most URLs collected from each company's website (careers page links + sitemap). More URLs = more pages checked, but a longer search."
          value={maxUrls}
          onChange={setMaxUrls}
        />
      </InnerStep>

      <InnerStep index={2} title="AI check">
        <AiCallFields
          value={settings.aiCheck}
          onChange={(aiCheck) => setSettings({ ...settings, aiCheck })}
          hint="Sent once per company with all collected URLs as {URLS}. Only the URLs the AI keeps are read. {COMPANY_NAME}, {COMPANY_DOMAIN} and the Dashboard {X} values are filled in too."
          models={models}
          defaultModel={defaultModel}
        />
      </InnerStep>

      <InnerStep index={3} title="Read each page">
        <NumberField label="Wait for each page (seconds)" value={timeoutSec} onChange={setTimeoutSec} />
        <NumberField label="Links read at the same time" value={concurrency} onChange={setConcurrency} />
      </InnerStep>

      <InnerStep index={4} title="Decide whether to keep each page">
        <AiCallFields
          value={settings.aiKeep}
          onChange={(aiKeep) => setSettings({ ...settings, aiKeep })}
          hint="Sent per company, up to 20 pages per call, as {PAGES} (URL, page title, Google job data if any, page text). {COMPANY_NAME} and the Dashboard {X} values are filled in too."
          models={models}
          defaultModel={defaultModel}
        />
      </InnerStep>

      <div className="flex justify-end">
        <Button icon={<Save size={16} />} onClick={save} disabled={saving || !valid} className="px-8">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
