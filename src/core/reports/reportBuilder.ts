// Collects what happens during one workflow run and turns it into a WorkflowReport when the run ends.
// The workflow controller creates one per run (`startReport`) and calls it at a few points; the report only
// reads data and never changes the workflow. Errors and "action required" entries are taken from the logs.
// Saving can never break the workflow: any error is only logged.
import type { ReportIssue, ReportJob, ReportJobStatus, ReportOutcome, SearchCriteria, WorkflowReport } from '../../shared/types'
import type { JobAdvert } from '../jobs/jobStore'
import type { Company } from '../workflow/steps/jobSources'
import { onJobSourcesFound } from '../workflow/steps/jobSources'
import type { ApplyResult } from '../workflow/steps/apply'
import { logStore } from '../logs/logStore'
import { reportStore } from './reportStore'

const MAX_ISSUES = 300

export interface ReportBuilder {
  /** The job adverts found by the Job Search stage. */
  jobs(jobs: JobAdvert[]): void
  /** Result of one application; 'no-cv' = skipped because no CV was generated. */
  result(url: string, result: ApplyResult | 'no-cv', note?: string): void
  /** Builds and saves the report. Safe to call more than once (only the first call counts). */
  finish(outcome: ReportOutcome): Promise<void>
}

const homePageOf = (domain: string): string => (domain ? `https://${domain}` : '')

function originOf(url: string): string {
  try {
    return new URL(url).origin
  } catch {
    return ''
  }
}

function toRow(result: ApplyResult | 'no-cv', note: string): { status: ReportJobStatus; reason: string } {
  const n = note.trim()
  switch (result) {
    case 'submitted':
      return { status: 'submitted', reason: n || 'Application submitted' }
    case 'needs_user':
      return { status: 'action-required', reason: `Needs your action: ${n || 'the page needs you to finish this step'}` }
    case 'cannot_apply':
      return { status: 'unsuccessful', reason: `Cannot apply: ${n || 'no way to apply on this page'}` }
    case 'failed':
      return { status: 'unsuccessful', reason: `Failed: ${n || 'unknown error'}` }
    case 'no-cv':
      return { status: 'unsuccessful', reason: 'No CV: the customised CV could not be generated' }
    case 'stopped':
      return { status: 'not-processed', reason: 'Stopped before the application finished' }
  }
}

export function startReport(criteria: SearchCriteria): ReportBuilder {
  const startedAt = Date.now()
  let companies: Company[] = []
  let adverts: JobAdvert[] = []
  const results = new Map<string, { status: ReportJobStatus; reason: string }>()
  const issues: ReportIssue[] = []
  let finished = false

  const offSources = onJobSourcesFound((list) => (companies = list))
  const offLogs = logStore.onNew((e) => {
    if ((e.type === 'error' || e.type === 'action-required') && issues.length < MAX_ISSUES) {
      issues.push({ time: e.timestamp, type: e.type, message: e.message, details: e.details })
    }
  })

  return {
    jobs(jobs) {
      adverts = jobs
    },

    result(url, result, note = '') {
      results.set(url, toRow(result, note))
    },

    async finish(outcome) {
      if (finished) return
      finished = true
      offSources()
      offLogs()
      try {
        const domainOf = new Map(companies.map((c) => [c.name, c.domain]))
        const notReached = outcome === 'stopped' ? 'Not reached: the workflow was stopped' : outcome === 'failed' ? 'Not reached: the workflow ended with an error' : 'Not processed'
        const jobRows: ReportJob[] = adverts.map((j) => {
          const r = results.get(j.url) ?? { status: 'not-processed' as const, reason: notReached }
          const domain = domainOf.get(j.company)
          return {
            company: j.company,
            homePage: domain ? homePageOf(domain) : originOf(j.url),
            url: j.url,
            title: [j.title, j.location].filter(Boolean).join(' — '),
            ...r
          }
        })
        const withJobs = new Set(adverts.map((j) => j.company))
        const noJobRows: ReportJob[] = companies
          .filter((c) => !withJobs.has(c.name))
          .map((c) => ({
            company: c.name,
            homePage: homePageOf(c.domain),
            url: '',
            title: '',
            status: 'no-jobs',
            reason: adverts.length || outcome === 'completed' ? 'No matching job adverts found on the company website' : notReached
          }))
        const count = (s: ReportJobStatus): number => jobRows.filter((r) => r.status === s).length

        const report: WorkflowReport = {
          id: `r${startedAt}`,
          startedAt,
          finishedAt: Date.now(),
          outcome,
          criteria: {
            jobTitle: criteria.jobTitle,
            location: criteria.location,
            companies: criteria.companies,
            searchProcess: criteria.searchProcess
          },
          stats: {
            companies: companies.length,
            companiesWithJobs: withJobs.size,
            jobAdverts: adverts.length,
            submitted: count('submitted'),
            unsuccessful: count('unsuccessful'),
            actionRequired: count('action-required'),
            notProcessed: count('not-processed'),
            errors: issues.filter((i) => i.type === 'error').length
          },
          jobs: [...jobRows, ...noJobRows],
          issues,
          filePath: ''
        }
        const saved = await reportStore.save(report)
        logStore.add('data', 'Workflow report saved', saved.filePath)
      } catch (err) {
        logStore.add('error', 'Could not save the workflow report', err instanceof Error ? err.message : String(err))
      }
    }
  }
}
