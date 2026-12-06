// Report of the latest workflow run, shown under the Dashboard form. Appears when a run finishes (or is stopped)
// and is loaded again from storage on the next app start. Table: Company | Home page | Job advert (with result + reason),
// plus run time, basic stats and the errors / "action required" entries of the run.
// ReportView is reused by Account → Storage → Reports.
import { useEffect, useState } from 'react'
import type { ReportJobStatus, ReportOutcome, WorkflowReport as Report } from '../../../shared/types'
import { api } from '../../hooks/useApi'
import { searchProcessLabel } from '../../../shared/options'

const OUTCOME: Record<ReportOutcome, { label: string; cls: string }> = {
  completed: { label: 'Completed', cls: 'bg-success/15 text-success' },
  stopped: { label: 'Stopped', cls: 'bg-warning/15 text-warning' },
  failed: { label: 'Failed', cls: 'bg-danger/15 text-danger' }
}

const STATUS: Record<ReportJobStatus, { label: string; cls: string; reason: string }> = {
  submitted: { label: 'Successful', cls: 'bg-success/15 text-success', reason: 'text-muted' },
  unsuccessful: { label: 'Unsuccessful', cls: 'bg-danger/15 text-danger', reason: 'text-danger' },
  'action-required': { label: 'Action required', cls: 'bg-warning/15 text-warning', reason: 'text-warning' },
  'not-processed': { label: 'Not processed', cls: 'bg-surface-2 text-muted', reason: 'text-muted' },
  'no-jobs': { label: 'No job adverts', cls: 'bg-surface-2 text-muted', reason: 'text-muted' }
}

const time = (ts: number): string => new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function duration(ms: number): string {
  const m = Math.round(ms / 60000)
  if (m < 1) return `${Math.max(1, Math.round(ms / 1000))} s`
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url)
    return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search) || url
  } catch {
    return url
  }
}

function Link({ url }: { url: string }) {
  if (!url) return <span className="text-muted">—</span>
  return (
    <button type="button" title={url} onClick={() => api.reports.openUrl(url)} className="break-all text-left text-accent hover:underline">
      {shortUrl(url)}
    </button>
  )
}

function Stat({ label, value, cls = '' }: { label: string; value: string | number; cls?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2">
      <div className="text-xs text-muted">{label}</div>
      <div className={`text-lg font-semibold ${cls}`}>{value}</div>
    </div>
  )
}

export function OutcomeBadge({ outcome }: { outcome: ReportOutcome }) {
  const o = OUTCOME[outcome]
  return <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${o.cls}`}>{o.label}</span>
}

export default function WorkflowReport() {
  const [report, setReport] = useState<Report | null>(null)

  useEffect(() => {
    api.reports.last().then((r) => r && setReport((cur) => cur ?? r))
    return api.reports.onNew(setReport)
  }, [])

  if (!report) return null
  return (
    <div className="mt-8 rounded-xl border border-border bg-surface p-6">
      <ReportView report={report} title="Last workflow report" />
    </div>
  )
}

/** The full report: header, stats, table, errors. Used on the Dashboard and in Account → Storage → Reports. */
export function ReportView({ report, title }: { report: Report; title?: string }) {
  const { stats, criteria } = report

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          <p className="mt-1 text-sm text-muted">
            {criteria.jobTitle} · {criteria.location} · {searchProcessLabel(criteria.searchProcess)}
            {criteria.companies.length > 0 && ` · Companies: ${criteria.companies.join(', ')}`}
          </p>
          <p className="mt-1 text-sm text-muted">
            {time(report.startedAt)} → {time(report.finishedAt)} ({duration(report.finishedAt - report.startedAt)})
          </p>
        </div>
        <OutcomeBadge outcome={report.outcome} />
      </div>

      <div className="grid grid-cols-4 gap-3">
        <Stat label="Companies with jobs" value={`${stats.companiesWithJobs}/${stats.companies}`} />
        <Stat label="Job adverts" value={stats.jobAdverts} />
        <Stat label="Successful" value={stats.submitted} cls="text-success" />
        <Stat label="Unsuccessful" value={stats.unsuccessful} cls={stats.unsuccessful ? 'text-danger' : ''} />
        <Stat label="Action required" value={stats.actionRequired} cls={stats.actionRequired ? 'text-warning' : ''} />
        <Stat label="Not processed" value={stats.notProcessed} />
        <Stat label="Errors" value={stats.errors} cls={stats.errors ? 'text-danger' : ''} />
        <Stat label="Duration" value={duration(report.finishedAt - report.startedAt)} />
      </div>

      {report.jobs.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full table-fixed text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted">
              <tr>
                <th className="w-1/5 px-3 py-2 font-medium">Company</th>
                <th className="w-1/4 px-3 py-2 font-medium">Home page</th>
                <th className="px-3 py-2 font-medium">Job advert</th>
              </tr>
            </thead>
            <tbody>
              {report.jobs.map((j, i) => {
                const s = STATUS[j.status]
                return (
                  <tr key={`${j.url || j.company}-${i}`} className="border-t border-border align-top">
                    <td className="break-words px-3 py-2">{j.company}</td>
                    <td className="px-3 py-2">
                      <Link url={j.homePage} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-col gap-1">
                        <span className={`w-fit rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
                        {j.url && <Link url={j.url} />}
                        {j.title && <span className="text-xs text-muted">{j.title}</span>}
                        {j.reason && <span className={`text-xs ${s.reason}`}>{j.reason}</span>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted">No companies or job adverts in this run.</p>
      )}

      {report.issues.length > 0 && (
        <details className="rounded-lg border border-border bg-surface-2 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">
            Errors and action required ({report.issues.length})
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {report.issues.map((it, i) => (
              <li key={i} className="text-sm">
                <span className="mr-2 font-mono text-xs text-muted">{new Date(it.time).toLocaleTimeString()}</span>
                <span className={it.type === 'error' ? 'text-danger' : 'text-warning'}>{it.type === 'error' ? 'Error' : 'Action required'}:</span>{' '}
                {it.message}
                {it.details && <div className="ml-16 line-clamp-2 break-all text-xs text-muted">{it.details}</div>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {report.filePath && <p className="break-all text-xs text-muted">Saved to: {report.filePath}</p>}
    </div>
  )
}
