// Pop-up content for the "Create an account" step: turn it on/off, set the fixed password used for every new website
// account, and how long to wait for the verification email. The email address comes from Settings → Email Connector.
import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import Button from '../../components/Button'
import Switch from '../../components/Switch'
import TextField from '../../components/TextField'
import { api } from '../../hooks/useApi'
import type { CreateAccountSettings as Settings } from '../../../shared/types'

const WAIT_OPTIONS = [
  { value: 60, label: '1 minute' },
  { value: 120, label: '2 minutes' },
  { value: 180, label: '3 minutes' },
  { value: 300, label: '5 minutes' },
  { value: 600, label: '10 minutes' }
]

export default function CreateAccountSettings({ onSaved }: { onSaved: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.workflowSettings.loadCreateAccount().then(setSettings)
    api.email.get().then((i) => setEmail(i.hasPassword ? i.email : ''))
  }, [])

  if (!settings) return <p className="text-sm text-muted">Loading…</p>

  const save = async () => {
    setSaving(true)
    try {
      await api.workflowSettings.saveCreateAccount({ enabled: settings.enabled, password, codeWaitSec: settings.codeWaitSec })
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        When a website asks to sign up or log in before applying, the app creates an account with your email and the password
        below. If the account already exists, it resets the password. It reads the verification email, enters the code or opens
        the link, then carries on with the application. Captchas still ask you for help. Accounts are listed in Account → Storage →
        Accounts.
      </p>

      <Switch label="Create accounts automatically" checked={settings.enabled} onChange={(enabled) => setSettings({ ...settings, enabled })} />

      <div className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">Email address</span>
        <div className="flex h-10 items-center rounded-lg border border-border bg-surface-2 px-3 text-sm">
          {email || <span className="text-danger">No mailbox linked</span>}
        </div>
        <span className="text-xs text-muted">From Settings → Email Connector. The app reads this mailbox for verification emails.</span>
      </div>

      <TextField
        label="Account password"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        placeholder={settings.hasPassword ? '•••••••• (saved — type to replace)' : 'Same password for every new account'}
        required={!settings.hasPassword}
      />
      <span className="-mt-2 text-xs text-muted">
        Stored encrypted on this computer and never sent to the AI. Use a strong one (upper and lower case, a number and a symbol)
        so most websites accept it.
      </span>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">Wait for the verification email</span>
        <select
          value={settings.codeWaitSec}
          onChange={(e) => setSettings({ ...settings, codeWaitSec: Number(e.target.value) })}
          className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
        >
          {WAIT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <div className="flex justify-end">
        <Button icon={<Save size={16} />} onClick={save} disabled={saving} className="px-8">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
