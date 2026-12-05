// Email connector screen: pick a provider (Gmail, Outlook, Yahoo, iCloud, other IMAP), enter email + app password,
// Save (checks the connection and syncs), status dot, Sync now, Disconnect, and the newest synced inbox messages.
// The password is stored encrypted by the core; the UI never receives it back.
import { useEffect, useState } from 'react'
import { ArrowLeft, Mail, RefreshCw, Save, Unplug } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import Button from '../../components/Button'
import TextField from '../../components/TextField'
import { api, useEmailConnector } from '../../hooks/useApi'
import { EMAIL_PROVIDERS } from '../../../shared/options'
import type { EmailConnectionStatus, EmailProvider } from '../../../shared/types'

const STATUS: Record<EmailConnectionStatus, { label: string; dot: string }> = {
  missing: { label: 'Not connected', dot: 'bg-danger' },
  invalid: { label: 'Sign-in rejected', dot: 'bg-danger' },
  checking: { label: 'Checking…', dot: 'bg-warning animate-pulse' },
  unverified: { label: 'Not verified', dot: 'bg-warning' },
  connected: { label: 'Connected', dot: 'bg-success' }
}

const when = (ms: number): string => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function EmailConnectorSettings({ onBack }: { onBack: () => void }) {
  const [info, setInfo] = useEmailConnector()
  const [provider, setProvider] = useState<EmailProvider>('gmail')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('993')
  const [busy, setBusy] = useState<'save' | 'sync' | 'disconnect' | null>(null)
  const [loaded, setLoaded] = useState(false)

  // Prefill the form once the saved settings arrive from core.
  useEffect(() => {
    if (!info || loaded) return
    setLoaded(true)
    if (!info.email) return
    setProvider(info.provider)
    setEmail(info.email)
    setHost(info.host)
    setPort(String(info.port))
  }, [info, loaded])

  const p = EMAIL_PROVIDERS.find((o) => o.value === provider) ?? EMAIL_PROVIDERS[0]
  const custom = provider === 'custom'
  const hasSaved = !!info?.hasPassword
  const canSave = !busy && email.trim() !== '' && (password.trim() !== '' || hasSaved) && (!custom || host.trim() !== '')

  const run = async (what: 'save' | 'sync' | 'disconnect') => {
    setBusy(what)
    try {
      if (what === 'save') {
        setInfo(await api.email.save({ provider, email, password, host, port: Number(port) || 993 }))
        setPassword('')
      } else if (what === 'sync') {
        setInfo(await api.email.sync())
      } else {
        setInfo(await api.email.disconnect())
        setEmail('')
        setPassword('')
        setHost('')
        setPort('993')
      }
    } finally {
      setBusy(null)
    }
  }

  const s = STATUS[info?.status ?? 'missing']
  const syncing = busy === 'sync' || !!info?.syncing

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader
        title="Email Connector"
        subtitle="Link your mailbox so the app can read emails sent to you, such as verification codes."
        right={
          <Button variant="secondary" icon={<ArrowLeft size={16} />} onClick={onBack}>
            Back
          </Button>
        }
      />

      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Mailbox</h2>
            <span className="flex items-center gap-2 text-sm text-muted" title={info?.message}>
              <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
              {s.label}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-muted">Provider</span>
            <div className="flex flex-wrap gap-2">
              {EMAIL_PROVIDERS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => setProvider(o.value)}
                  aria-pressed={provider === o.value}
                  className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                    provider === o.value ? 'border-accent bg-accent text-white' : 'border-border bg-surface-2 hover:border-accent'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted">{p.help}</span>
          </div>

          <TextField label="Email address" required type="email" autoComplete="off" value={email} onChange={setEmail} placeholder="you@gmail.com" />
          <TextField
            label="App password"
            required
            type="password"
            autoComplete="off"
            value={password}
            onChange={setPassword}
            placeholder={hasSaved ? 'Saved — type a new one to replace it' : 'e.g. abcd efgh ijkl mnop'}
          />

          {custom && (
            <div className="grid grid-cols-[1fr_8rem] gap-4">
              <TextField label="IMAP server" required value={host} onChange={setHost} placeholder="imap.example.com" />
              <TextField label="Port (SSL/TLS)" required inputMode="numeric" value={port} onChange={(v) => setPort(v.replace(/\D/g, ''))} />
            </div>
          )}

          {info?.message && <p className="text-xs text-muted">{info.message}</p>}

          <div className="flex justify-end gap-3">
            {hasSaved && (
              <Button variant="danger" icon={<Unplug size={16} />} disabled={!!busy} onClick={() => run('disconnect')}>
                Disconnect
              </Button>
            )}
            <Button icon={<Save size={16} />} disabled={!canSave} onClick={() => run('save')} className="px-8">
              {busy === 'save' ? 'Connecting…' : 'Save'}
            </Button>
          </div>
        </section>

        {hasSaved && (
          <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">Inbox</h2>
                <p className="text-xs text-muted">
                  {info?.lastSyncAt ? `Last synced ${when(info.lastSyncAt)}` : 'Not synced yet'} · syncs automatically every 5 minutes
                </p>
              </div>
              <Button variant="secondary" icon={<RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />} disabled={!!busy || syncing} onClick={() => run('sync')}>
                {syncing ? 'Syncing…' : 'Sync now'}
              </Button>
            </div>

            {info?.messages.length ? (
              <ul className="flex flex-col divide-y divide-border">
                {info.messages.map((m) => (
                  <li key={m.uid} className="flex items-start gap-3 py-2.5">
                    <Mail size={16} className="mt-0.5 shrink-0 text-muted" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.subject}</p>
                      <p className="truncate text-xs text-muted">{m.from}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted">{m.date ? when(m.date) : ''}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No messages synced.</p>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
