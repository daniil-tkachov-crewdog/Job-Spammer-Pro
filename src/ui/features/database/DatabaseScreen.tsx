// Database tab: hand-picked company / agency / job board websites and the links scraped from their career pages.
// Toolbar: type filter, Sync (re-scrape all non-frozen), Delete / Freeze (ticked rows), Add (pop-up, then scrape).
import { useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, RefreshCw, Snowflake, Trash2 } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import Button from '../../components/Button'
import Modal from '../../components/Modal'
import { api } from '../../hooks/useApi'
import type { DbEntry, DbState, JobSource } from '../../../shared/types'
import { DB_TYPE_OPTIONS } from './dbTypes'
import AddSourcesModal from './AddSourcesModal'

type Filter = JobSource | 'all'

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })

function LinkCell({ url }: { url: string }) {
  return (
    <button type="button" onClick={() => void api.reports.openUrl(url)} className="max-w-full truncate text-left text-accent hover:underline" title={url}>
      {url.replace(/^https?:\/\//, '')}
    </button>
  )
}

export default function DatabaseScreen() {
  const [state, setState] = useState<DbState>({ entries: [], syncing: [], active: [] })
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [adding, setAdding] = useState(false)
  const [jobsOf, setJobsOf] = useState<DbEntry | null>(null)

  useEffect(() => {
    api.database.state().then(setState)
    return api.database.onChange(setState)
  }, [])

  // Drop ticks of entries that no longer exist.
  useEffect(() => {
    const ids = new Set(state.entries.map((e) => e.id))
    setSelected((s) => (([...s].every((id) => ids.has(id))) ? s : new Set([...s].filter((id) => ids.has(id)))))
  }, [state.entries])

  const rows = useMemo(() => state.entries.filter((e) => filter === 'all' || e.type === filter), [state.entries, filter])
  const syncing = new Set(state.syncing)
  const active = new Set(state.active ?? [])
  const chosen = state.entries.filter((e) => selected.has(e.id))
  const allFrozen = chosen.length > 0 && chosen.every((e) => e.frozen)
  const allTicked = rows.length > 0 && rows.every((r) => selected.has(r.id))

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const toggleAll = () => setSelected(allTicked ? new Set() : new Set(rows.map((r) => r.id)))

  const remove = async () => {
    if (!confirm(`Delete ${chosen.length} ${chosen.length === 1 ? 'entry' : 'entries'} from the database?`)) return
    await api.database.remove(chosen.map((e) => e.id))
    setSelected(new Set())
  }

  return (
    <div className="mx-auto max-w-6xl p-8">
      <ScreenHeader title="Database" subtitle="Verified websites where the app looks for jobs." right={<span className="text-sm text-muted">{rows.length} entries</span>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
          className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
        >
          <option value="all">All types</option>
          {DB_TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <div className="flex-1" />
        <Button
          variant="secondary"
          icon={state.syncing.length ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          disabled={!state.entries.length || state.syncing.length > 0}
          onClick={() => void api.database.sync()}
        >
          {state.syncing.length ? `Syncing (${state.syncing.length})` : 'Sync'}
        </Button>
        <Button variant={chosen.length ? 'danger' : 'secondary'} icon={<Trash2 size={16} />} disabled={!chosen.length} onClick={() => void remove()}>
          Delete
        </Button>
        <Button
          variant="secondary"
          icon={<Snowflake size={16} />}
          disabled={!chosen.length}
          onClick={() => void api.database.setFrozen(chosen.map((e) => e.id), !allFrozen)}
        >
          {allFrozen ? 'Unfreeze' : 'Freeze'}
        </Button>
        <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>
          Add
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full table-fixed text-sm">
          <thead className="border-b border-border text-left text-xs text-muted">
            <tr>
              <th className="w-10 px-3 py-3">
                <input type="checkbox" checked={allTicked} onChange={toggleAll} disabled={!rows.length} className="accent-accent" />
              </th>
              <th className="px-3 py-3 font-medium">Company name</th>
              <th className="px-3 py-3 font-medium">Website</th>
              <th className="px-3 py-3 font-medium">Career page</th>
              <th className="w-32 px-3 py-3 font-medium">Jobs</th>
              <th className="w-32 px-3 py-3 font-medium">Date added</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className={`border-b border-border last:border-0 ${e.frozen ? 'opacity-45' : ''} ${selected.has(e.id) ? 'bg-surface-2' : ''}`}>
                <td className="px-3 py-3">
                  <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="accent-accent" />
                </td>
                <td className="truncate px-3 py-3" title={e.name}>
                  <span className="flex items-center gap-1.5">
                    {e.frozen && <Snowflake size={14} className="shrink-0 text-muted" />}
                    <span className="truncate">{e.name}</span>
                  </span>
                </td>
                <td className="px-3 py-3">
                  <LinkCell url={`https://${e.domain}`} />
                </td>
                <td className="px-3 py-3">
                  <LinkCell url={e.careersUrl} />
                </td>
                <td className="px-3 py-3">
                  {active.has(e.id) ? (
                    <span className="flex items-center gap-1.5 text-muted">
                      <Loader2 size={14} className="animate-spin" /> Scraping…
                    </span>
                  ) : syncing.has(e.id) ? (
                    <span className="text-muted">Queued</span>
                  ) : e.lastError && !e.jobs.length ? (
                    <span className="text-danger" title={e.lastError}>
                      Failed
                    </span>
                  ) : (
                    <button type="button" onClick={() => setJobsOf(e)} disabled={!e.jobs.length} className="text-accent hover:underline disabled:text-muted disabled:no-underline">
                      {e.jobs.length} {e.jobs.length === 1 ? 'link' : 'links'}
                    </button>
                  )}
                </td>
                <td className="px-3 py-3 text-muted">{fmtDate(e.addedAt)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="px-3 py-10 text-center text-muted">
                  Nothing here yet. Click "Add" to add websites.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {adding && (
        <AddSourcesModal
          defaultType={filter === 'all' ? 'companies' : filter}
          onClose={() => setAdding(false)}
          onAdd={(entries) => {
            setAdding(false)
            void api.database.add(entries)
          }}
        />
      )}

      {jobsOf && (
        <Modal title={`${jobsOf.name}: ${jobsOf.jobs.length} links`} onClose={() => setJobsOf(null)} wide>
          <ol className="flex flex-col gap-1.5 overflow-y-auto text-sm">
            {jobsOf.jobs.map((url) => (
              <li key={url} className="truncate">
                <LinkCell url={url} />
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </div>
  )
}
