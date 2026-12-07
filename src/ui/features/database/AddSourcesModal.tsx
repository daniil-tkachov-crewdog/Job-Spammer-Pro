// "Add" pop-up of the Database tab. First screen: "Upload a file" or "Enter manually".
// Manual: one row per website (type, name, main domain, career page); "Add more" adds rows.
// File: a spreadsheet with 3 columns (company name, website, career page), see FileImport.
import { useState } from 'react'
import { ArrowLeft, FileSpreadsheet, Keyboard, Plus, Trash2 } from 'lucide-react'
import Modal from '../../components/Modal'
import Button from '../../components/Button'
import type { DbEntryInput, JobSource } from '../../../shared/types'
import { DB_TYPE_OPTIONS } from './dbTypes'
import FileImport from './FileImport'

const INPUT = 'h-10 w-full rounded-lg border bg-surface-2 px-3 text-sm outline-none focus:border-accent'

const emptyRow = (type: JobSource): DbEntryInput => ({ type, name: '', domain: '', careersUrl: '' })

export const withScheme = (url: string) => (/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`)

export function validUrl(url: string): boolean {
  try {
    const u = new URL(withScheme(url))
    return u.hostname.includes('.')
  } catch {
    return false
  }
}

interface Props {
  defaultType: JobSource
  onClose: () => void
  onAdd: (entries: DbEntryInput[]) => void
}

export default function AddSourcesModal({ defaultType, onClose, onAdd }: Props) {
  const [mode, setMode] = useState<'choose' | 'manual' | 'file'>('choose')
  const [rows, setRows] = useState<DbEntryInput[]>([emptyRow(defaultType)])
  const [tried, setTried] = useState(false)

  const set = (i: number, patch: Partial<DbEntryInput>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)))
  const errors = rows.map((r) => ({ name: !r.name.trim(), domain: !validUrl(r.domain), careersUrl: !validUrl(r.careersUrl) }))
  const hasErrors = errors.some((e) => e.name || e.domain || e.careersUrl)

  const submit = () => {
    setTried(true)
    if (hasErrors) return
    onAdd(
      rows.map((r) => ({
        type: r.type,
        name: r.name.trim(),
        domain: new URL(withScheme(r.domain)).hostname.replace(/^www\./, ''),
        careersUrl: withScheme(r.careersUrl)
      }))
    )
  }

  const border = (bad: boolean) => (tried && bad ? 'border-danger' : 'border-border')

  const back = (
    <Button variant="secondary" icon={<ArrowLeft size={16} />} onClick={() => setMode('choose')}>
      Back
    </Button>
  )

  if (mode === 'choose')
    return (
      <Modal title="Add to database" onClose={onClose}>
        <div className="grid grid-cols-2 gap-3">
          {[
            { id: 'file' as const, icon: FileSpreadsheet, title: 'Upload a file', hint: 'Excel / CSV with 3 columns: name, website, career page' },
            { id: 'manual' as const, icon: Keyboard, title: 'Enter manually', hint: 'Type or paste each website' }
          ].map(({ id, icon: Icon, title, hint }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface-2 p-6 text-center transition-colors hover:border-accent"
            >
              <Icon size={28} className="text-accent" />
              <span className="text-sm font-medium">{title}</span>
              <span className="text-xs text-muted">{hint}</span>
            </button>
          ))}
        </div>
      </Modal>
    )

  if (mode === 'file')
    return (
      <Modal title="Upload a file" onClose={onClose} wide>
        <FileImport defaultType={defaultType} onAdd={onAdd} back={back} />
      </Modal>
    )

  return (
    <Modal title="Add to database" onClose={onClose} wide>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[150px_1fr_1fr_1.4fr_32px] gap-2 text-xs text-muted">
          <span>Type</span>
          <span>Name</span>
          <span>Main domain</span>
          <span>Career page</span>
          <span />
        </div>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[150px_1fr_1fr_1.4fr_32px] items-center gap-2">
            <select value={r.type} onChange={(e) => set(i, { type: e.target.value as JobSource })} className={`${INPUT} border-border`}>
              {DB_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <input value={r.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Acme Ltd" className={`${INPUT} ${border(errors[i].name)}`} />
            <input value={r.domain} onChange={(e) => set(i, { domain: e.target.value })} placeholder="acme.com" className={`${INPUT} ${border(errors[i].domain)}`} />
            <input
              value={r.careersUrl}
              onChange={(e) => set(i, { careersUrl: e.target.value })}
              placeholder="acme.com/careers"
              className={`${INPUT} ${border(errors[i].careersUrl)}`}
            />
            <button
              type="button"
              title="Remove row"
              disabled={rows.length === 1}
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-danger disabled:opacity-30"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {tried && hasErrors && <p className="text-xs text-danger">Fill in every name and a valid domain / career page URL.</p>}
        <div className="mt-2 flex items-center justify-between">
          <Button variant="secondary" icon={<Plus size={16} />} onClick={() => setRows((rs) => [...rs, emptyRow(rs[rs.length - 1].type)])}>
            Add more
          </Button>
          <div className="flex gap-2">
            {back}
            <Button onClick={submit}>Add & scrape</Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
