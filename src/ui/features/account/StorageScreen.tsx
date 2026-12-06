// Account → Storage: three folders, "CVs", "Reports" and "Accounts".
// CVs: generated CVs (file name, job description on hover, created date); clicking a file opens the in-app PDF viewer.
// Reports: saved workflow reports (<storage>/reports); clicking one opens the full report.
// Accounts: website accounts created or used by the "Create an account" step (domain, email, last step, dates).
// All update live as files / accounts are created or deleted.
import { useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink, FileText, Folder, FolderOpen } from 'lucide-react'
import Button from '../../components/Button'
import Modal from '../../components/Modal'
import PdfViewer from '../../components/PdfViewer'
import ScreenHeader from '../../components/ScreenHeader'
import { api } from '../../hooks/useApi'
import type { CvFile, SiteAccount, SiteAccountStatus, WorkflowReport } from '../../../shared/types'
import { OutcomeBadge, ReportView } from '../dashboard/WorkflowReport'

const ACCOUNT_STATUS: Record<SiteAccountStatus, string> = {
  created: 'Account created',
  password_reset: 'Password reset',
  logged_in: 'Logged in'
}

export default function StorageScreen({ onBack }: { onBack: () => void }) {
  const [files, setFiles] = useState<CvFile[] | null>(null)
  const [open, setOpen] = useState<{ file: CvFile; data?: Uint8Array; error?: string } | null>(null)
  const [folder, setFolder] = useState<'cvs' | 'reports' | 'accounts'>('cvs')
  const [accounts, setAccounts] = useState<SiteAccount[] | null>(null)
  const [reports, setReports] = useState<WorkflowReport[] | null>(null)
  const [openReport, setOpenReport] = useState<WorkflowReport | null>(null)

  useEffect(() => {
    api.accounts.list().then(setAccounts).catch(() => setAccounts([]))
    return api.accounts.onChange(setAccounts)
  }, [])

  useEffect(() => {
    api.reports.list().then(setReports).catch(() => setReports([]))
    return api.reports.onNew((r) => setReports((list) => [r, ...(list ?? []).filter((x) => x.filePath !== r.filePath)]))
  }, [])

  useEffect(() => {
    api.cvLibrary.list().then(setFiles)
    const offAdded = api.cvLibrary.onAdded((f) => setFiles((list) => [f, ...(list ?? []).filter((x) => x.id !== f.id)]))
    const offRemoved = api.cvLibrary.onRemoved((id) => setFiles((list) => list && list.filter((x) => x.id !== id)))
    return () => {
      offAdded()
      offRemoved()
    }
  }, [])

  const view = async (file: CvFile) => {
    setOpen({ file })
    try {
      setOpen({ file, data: await api.cvLibrary.read(file.id) })
    } catch {
      setOpen({ file, error: 'Could not open the file. It may have been moved or deleted.' })
    }
  }

  return (
    <div className="mx-auto max-w-4xl p-8">
      <ScreenHeader
        title="Storage"
        subtitle="Generated CVs, workflow reports and website accounts. New ones appear here as soon as they are created."
        right={
          <Button variant="secondary" icon={<ArrowLeft size={16} />} onClick={onBack}>
            Back
          </Button>
        }
      />

      <div className="mb-5 flex gap-3">
        {(
          [
            { id: 'cvs', label: 'CVs', count: files?.length },
            { id: 'reports', label: 'Reports', count: reports?.length },
            { id: 'accounts', label: 'Accounts', count: accounts?.length }
          ] as const
        ).map((f) => {
          const Icon = folder === f.id ? FolderOpen : Folder
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFolder(f.id)}
              className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
                folder === f.id ? 'border-accent bg-surface-2 text-text' : 'border-border bg-surface text-muted hover:text-text'
              }`}
            >
              <Icon size={18} className={folder === f.id ? 'text-accent' : ''} />
              {f.label}
              {f.count !== undefined && <span className="text-xs text-muted">({f.count})</span>}
            </button>
          )
        })}
      </div>

      {folder === 'accounts' ? (
        accounts === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : accounts.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
            No accounts yet. Websites where the "Create an account" step creates or uses an account appear here.
          </p>
        ) : (
          <div className="rounded-xl border border-border bg-surface">
            <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_auto_auto] gap-4 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
              <span>Website</span>
              <span>Email</span>
              <span>Last step</span>
              <span>Last used</span>
            </div>
            <ul>
              {accounts.map((a) => (
                <li
                  key={`${a.domain}|${a.email}`}
                  className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_auto_auto] items-center gap-4 border-b border-border px-4 py-3 text-sm last:border-b-0"
                >
                  <button
                    type="button"
                    onClick={() => api.reports.openUrl(a.url)}
                    className="flex min-w-0 items-center gap-2 text-left text-accent hover:underline"
                    title={a.url}
                  >
                    <ExternalLink size={16} className="shrink-0" />
                    <span className="truncate">{a.domain}</span>
                  </button>
                  <span className="truncate text-muted">{a.email}</span>
                  <span className="whitespace-nowrap text-muted" title={`First created / accessed: ${new Date(a.createdAt).toLocaleString()}`}>
                    {ACCOUNT_STATUS[a.status]}
                  </span>
                  <span className="whitespace-nowrap text-muted">{new Date(a.lastUsedAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : folder === 'reports' ? (
        reports === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : reports.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
            No reports yet. A report is saved here each time a workflow run finishes.
          </p>
        ) : (
          <div className="rounded-xl border border-border bg-surface">
            <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_auto] gap-4 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
              <span>Report file</span>
              <span>Summary</span>
              <span>Finished</span>
            </div>
            <ul>
              {reports.map((r) => (
                <li
                  key={r.filePath}
                  className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_auto] items-center gap-4 border-b border-border px-4 py-3 text-sm last:border-b-0"
                >
                  <button
                    type="button"
                    onClick={() => setOpenReport(r)}
                    className="flex min-w-0 items-center gap-2 text-left text-accent hover:underline"
                    title={r.filePath}
                  >
                    <FileText size={16} className="shrink-0" />
                    <span className="truncate">{r.filePath.split(/[\\/]/).pop()}</span>
                  </button>
                  <div className="flex min-w-0 items-center gap-2">
                    <OutcomeBadge outcome={r.outcome} />
                    <p className="truncate text-muted">
                      {r.criteria.jobTitle} · {r.stats.submitted} successful · {r.stats.unsuccessful} unsuccessful · {r.stats.actionRequired} action required
                    </p>
                  </div>
                  <span className="whitespace-nowrap text-muted">{new Date(r.finishedAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : files === null ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : files.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No CVs generated yet.</p>
      ) : (
        <div className="rounded-xl border border-border bg-surface">
          <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_auto] gap-4 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
            <span>CV file</span>
            <span>Job description</span>
            <span>Created</span>
          </div>
          <ul>
            {files.map((f) => (
              <li
                key={f.id}
                className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_auto] items-center gap-4 border-b border-border px-4 py-3 text-sm last:border-b-0"
              >
                <button
                  type="button"
                  onClick={() => view(f)}
                  className="flex min-w-0 items-center gap-2 text-left text-accent hover:underline"
                  title={f.filePath}
                >
                  <FileText size={16} className="shrink-0" />
                  <span className="truncate">{f.fileName}</span>
                </button>
                <div className="group relative min-w-0">
                  <p className="truncate text-muted">{f.jobDescription || '—'}</p>
                  {f.jobDescription && (
                    <div className="invisible absolute left-0 top-full z-20 mt-1 max-h-80 w-[32rem] max-w-[70vw] overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-surface-2 p-3 text-xs text-text opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100">
                      {f.jobDescription}
                    </div>
                  )}
                </div>
                <span className="whitespace-nowrap text-muted">{new Date(f.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {openReport && (
        <Modal title={openReport.filePath.split(/[\\/]/).pop() ?? 'Report'} onClose={() => setOpenReport(null)} wide>
          <ReportView report={openReport} />
        </Modal>
      )}

      {open && (
        <Modal title={open.file.fileName} onClose={() => setOpen(null)} wide>
          {open.error ? (
            <p className="text-sm text-danger">{open.error}</p>
          ) : open.data ? (
            <PdfViewer data={open.data} />
          ) : (
            <p className="text-sm text-muted">Loading…</p>
          )}
        </Modal>
      )}
    </div>
  )
}
