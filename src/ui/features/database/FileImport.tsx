// "Upload a file" screen of the Database "Add" pop-up. Reads an Excel / CSV / ODS spreadsheet in memory (the file is
// never saved): every sheet, 3 columns — company name, company website, career page. A header row is skipped.
// "Run" adds the valid rows to the Database (then they are scraped); the file data is cleared right after.
import { useRef, useState, type ReactNode } from 'react'
import { Loader2, Play, Upload, X } from 'lucide-react'
import { read, utils } from 'xlsx'
import Button from '../../components/Button'
import type { DbEntryInput, JobSource } from '../../../shared/types'
import { DB_TYPE_OPTIONS } from './dbTypes'
import { validUrl, withScheme } from './AddSourcesModal'

const ACCEPT = '.xlsx,.xls,.xlsm,.csv,.ods'

interface Parsed {
  fileName: string
  rows: Omit<DbEntryInput, 'type'>[]
  skipped: string[]
}

const cell = (v: unknown): string => String(v ?? '').trim()

async function parseFile(file: File): Promise<Parsed> {
  const wb = read(await file.arrayBuffer())
  const rows: Parsed['rows'] = []
  const skipped: string[] = []
  const seen = new Set<string>()
  for (const name of wb.SheetNames) {
    const data = utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, blankrows: false, defval: '' })
    data.forEach((r, i) => {
      const [company, site, careers] = [cell(r[0]), cell(r[1]), cell(r[2])]
      if (!company && !site && !careers) return
      const where = `${wb.SheetNames.length > 1 ? `${name} ` : ''}row ${i + 1}`
      if (!validUrl(site) || !validUrl(careers) || !company) {
        // First row without links = column headers.
        if (i > 0 || validUrl(site) || validUrl(careers)) skipped.push(`${where}: ${[company, site, careers].join(' | ') || 'empty'}`)
        return
      }
      const careersUrl = withScheme(careers)
      if (seen.has(careersUrl.toLowerCase())) {
        skipped.push(`${where}: duplicate career page`)
        return
      }
      seen.add(careersUrl.toLowerCase())
      rows.push({ name: company, domain: new URL(withScheme(site)).hostname.replace(/^www\./, ''), careersUrl })
    })
  }
  return { fileName: file.name, rows, skipped }
}

interface Props {
  defaultType: JobSource
  onAdd: (entries: DbEntryInput[]) => void
  back: ReactNode
}

export default function FileImport({ defaultType, onAdd, back }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [type, setType] = useState<JobSource>(defaultType)
  const [parsed, setParsed] = useState<Parsed | null>(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [dragOver, setDragOver] = useState(false)

  const clear = () => {
    setParsed(null)
    if (input.current) input.current.value = ''
  }

  const load = async (file: File | undefined) => {
    if (!file) return
    setReading(true)
    setError('')
    setParsed(null)
    try {
      const p = await parseFile(file)
      if (!p.rows.length) setError('No valid rows found. Each row needs: company name, website, career page.')
      setParsed(p)
    } catch (err) {
      setError(`Could not read the file: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setReading(false)
      if (input.current) input.current.value = ''
    }
  }

  const run = () => {
    if (!parsed?.rows.length) return
    const entries = parsed.rows.map((r) => ({ ...r, type }))
    clear() // the file data is not kept once copied to the Database
    onAdd(entries)
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">Type of all websites in the file</span>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as JobSource)}
          className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
        >
          {DB_TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          void load(e.dataTransfer.files[0])
        }}
        className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          dragOver ? 'border-accent bg-accent/5' : 'border-border hover:border-accent'
        }`}
      >
        {reading ? <Loader2 size={28} className="animate-spin text-accent" /> : <Upload size={28} className="text-accent" />}
        <span className="text-sm font-medium">{reading ? 'Reading…' : 'Click or drop a spreadsheet here'}</span>
        <span className="text-xs text-muted">Excel (.xlsx, .xls), CSV or ODS · 3 columns: company name, website, career page</span>
      </button>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => void load(e.target.files?.[0])} />

      {parsed && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2/40 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-medium">{parsed.fileName}</span>
            <button type="button" onClick={clear} title="Remove file" className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-danger">
              <X size={16} />
            </button>
          </div>
          <span className="text-muted">
            {parsed.rows.length} websites ready{parsed.skipped.length ? ` · ${parsed.skipped.length} rows skipped` : ''}
          </span>
          {parsed.rows.length > 0 && (
            <ul className="max-h-40 overflow-y-auto text-xs text-muted">
              {parsed.rows.map((r) => (
                <li key={r.careersUrl} className="truncate">
                  {r.name} — {r.domain} — {r.careersUrl}
                </li>
              ))}
            </ul>
          )}
          {parsed.skipped.length > 0 && (
            <details className="text-xs text-danger">
              <summary className="cursor-pointer">Skipped rows</summary>
              <ul className="mt-1 max-h-32 overflow-y-auto">
                {parsed.skipped.map((s) => (
                  <li key={s} className="truncate">
                    {s}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}

      <div className="flex items-center justify-between">
        {back}
        <Button icon={<Play size={16} />} disabled={!parsed?.rows.length} onClick={run}>
          Run
        </Button>
      </div>
    </div>
  )
}
