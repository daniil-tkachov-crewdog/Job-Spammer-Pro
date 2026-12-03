// Pop-up content for the "Generate PDF customised CV" step: where CVs are stored,
// ID in the file name ("Fullname-ID.pdf") and how long CVs are kept.
import { useEffect, useState } from 'react'
import { FolderOpen, Save } from 'lucide-react'
import Button from '../../components/Button'
import Switch from '../../components/Switch'
import { api } from '../../hooks/useApi'
import { CV_RETENTION_OPTIONS } from '../../../shared/options'
import type { CvRetention, CvStorage, PdfCvSettings as Settings } from '../../../shared/types'

const SELECT = 'h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent'

export default function PdfCvSettings({ onSaved }: { onSaved: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.workflowSettings.loadPdfCv().then(setSettings)
  }, [])

  if (!settings) return <p className="text-sm text-muted">Loading…</p>

  const set = (patch: Partial<Settings>) => setSettings({ ...settings, ...patch })
  const needsFolder = settings.storage === 'custom' && !settings.folder

  const pickFolder = async () => {
    const folder = await api.workflowSettings.pickFolder()
    if (folder) set({ folder })
  }

  const save = async () => {
    setSaving(true)
    try {
      await api.workflowSettings.savePdfCv(settings)
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">CV Storage</span>
        <select value={settings.storage} onChange={(e) => set({ storage: e.target.value as CvStorage })} className={SELECT}>
          <option value="app">Job Spammer Storage</option>
          <option value="custom">Choose your folder</option>
        </select>
      </label>

      {settings.storage === 'custom' && (
        <div className="flex items-center gap-3">
          <Button variant="secondary" icon={<FolderOpen size={16} />} onClick={pickFolder}>
            {settings.folder ? 'Change folder' : 'Choose folder'}
          </Button>
          <span className={`truncate text-sm ${settings.folder ? '' : 'text-danger'}`} title={settings.folder}>
            {settings.folder || 'No folder chosen'}
          </span>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Switch label="ID Generation" checked={settings.idGeneration} onChange={(v) => set({ idGeneration: v })} />
        <span className="text-xs text-muted">
          Adds a unique ID to each CV file name ("Fullname-ID.pdf") so the right CV is uploaded for each application.
        </span>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">Keep CVs for</span>
        <select value={settings.retention} onChange={(e) => set({ retention: e.target.value as CvRetention })} className={SELECT}>
          {CV_RETENTION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <div className="flex justify-end">
        <Button icon={<Save size={16} />} onClick={save} disabled={saving || needsFolder} className="px-8">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
