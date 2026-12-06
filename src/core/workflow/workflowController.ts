// Start / pause / resume / stop state machine for the job-search workflow, and the step runner.
// Each Dashboard job title is queued and runs its own workflow (own logs + report), one after another;
// titles added on the Dashboard while it runs join the queue. Stop also clears the queue.
// Step 1 "Get the entry data", then the Job Search stage branches by the Dashboard "Job Search Process":
// - AI-based: 2 "Identify job sources", 3 "Run web search query" (careers pages in the Browser tab + AI).
// Where to look (Settings → Workflow) = Recruitment agencies: step 2 is "Identify recruitment agencies" and the next
// steps read the agencies' own websites; the rest of the workflow is the same.
// - Scripted: steps/scriptedSearch.ts.
// - Database Search: steps/databaseSearch.ts — the Database tab's stored links of the "Where to look" type, filtered by
//   script and checked live in the Browser tab (no AI). Job boards are searched only this way.
// The job adverts found are saved, then for each one: CV Generation stage (steps/cvGeneration.ts) and
// Application stage (steps/apply.ts) with that CV.
// Every step writes its progress to the logs.
// When the run ends (finished, failed or stopped) a report is built and saved (core/reports), shown on the Dashboard.
// Pause takes effect between steps; Stop also cancels a running AI request.
import type { JobSource, SearchCriteria, WorkflowStatus } from '../../shared/types'
import { JOB_SOURCE_OPTIONS, jobSourceAllowed, jobSourceWords, searchProcessLabel } from '../../shared/options'
import { workflowSettings } from './workflowSettings'
import { logStore, type LogTask } from '../logs/logStore'
import { cvLibrary } from '../cv/cvLibrary'
import { startReport, type ReportBuilder } from '../reports/reportBuilder'
import { jobStore, type JobAdvert } from '../jobs/jobStore'
import { applyToJob, type ApplyResult } from './steps/apply'
import { generateCv } from './steps/cvGeneration'
import { dashboardStore } from './dashboardStore'
import { describeValues, getEntryData, type EntryValues } from './steps/entryData'
import { identifyJobSources } from './steps/jobSources'
import { runScriptedSearch } from './steps/scriptedSearch'
import { runDatabaseSearch } from './steps/databaseSearch'
import { runWebSearch } from './steps/webSearch'

const list = (items: string[]): string => (items.length ? items.join(', ') : '—')

/** Human-readable, one field per line. */
function describe(c: SearchCriteria, source: JobSource): string {
  const w = jobSourceWords(source)
  return [
    `Where to look: ${JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label}`,
    `Job titles: ${list(c.jobTitles)}`,
    `Location: ${c.location}`,
    `${w.Many}: ${list(c.companies)}`,
    `Job type: ${list(c.jobTypes)}`,
    `Seniority: ${list(c.seniority)}`,
    `Business sector: ${c.sector?.trim() || '—'}`,
    `${w.Many} to find: ${c.companyCount}`,
    `Job Search Process: ${searchProcessLabel(c.searchProcess)}`
  ].join('\n')
}

type Listener = (status: WorkflowStatus) => void

let status: WorkflowStatus = 'idle'
let abort: AbortController | null = null
let workflowTask: LogTask | null = null
let report: ReportBuilder | null = null
let resumeWaiter: (() => void) | null = null
let queue: string[] = []
let baseCriteria: SearchCriteria | null = null
let jobSource: JobSource = 'companies'
const listeners = new Set<Listener>()

function setStatus(next: WorkflowStatus): WorkflowStatus {
  status = next
  if (next !== 'paused') {
    resumeWaiter?.()
    resumeWaiter = null
  }
  listeners.forEach((l) => l(status))
  return status
}

/** Waits while paused. Returns false if the run was stopped. */
async function checkpoint(signal: AbortSignal): Promise<boolean> {
  if (status === 'paused') await new Promise<void>((r) => (resumeWaiter = r))
  return !signal.aborted
}

/** Job Search stage, "AI-based" branch: AI picks companies, then their careers pages are read. Returns the job adverts, or null. */
async function runAiSearch(values: EntryValues, signal: AbortSignal, source: JobSource): Promise<JobAdvert[] | null> {
  const w = jobSourceWords(source)
  const stepName = source === 'agencies' ? 'Identify recruitment agencies' : 'Identify job sources'
  if (!(await checkpoint(signal))) return null
  const step2 = logStore.task('system', `Step 2: ${stepName}`)
  const companies = await identifyJobSources(values, signal, source)
  if (signal.aborted) return null
  if (!companies) {
    step2.end('failed')
    logStore.add('error', `Workflow ended: ${stepName} failed`)
    return null
  }
  step2.end()

  if (!(await checkpoint(signal))) return null
  const step3 = logStore.task(
    'system',
    'Step 3: Run web search query',
    `${companies.length} ${source === 'agencies' ? 'agency jobs' : 'careers'} pages — watch them in the Browser tab`
  )
  const results = await runWebSearch(companies, values, signal, () => checkpoint(signal))
  if (signal.aborted) return null
  step3.end()
  const total = results.reduce((n, r) => n + r.links.length, 0)
  logStore.add(
    'data',
    `Web search done: ${total} job adverts from ${results.length}/${companies.length} ${w.many}`,
    results
      .filter((r) => r.links.length)
      .map((r) => `${r.company.name} (${r.links.length}):\n${r.links.join('\n')}`)
      .join('\n\n') || 'No job adverts found'
  )

  if (!(await checkpoint(signal))) return null
  const step5 = logStore.task('system', 'Step 5: Save the job advert pages')
  const seen = new Set<string>()
  const jobs: JobAdvert[] = results.flatMap((r) =>
    r.links.filter((url) => !seen.has(url) && seen.add(url)).map((url) => ({ url, company: r.company.name, title: '', location: '' }))
  )
  const added = await jobStore.save(jobs)
  step5.end('done', { details: `${jobs.length} saved (${added} new)` })
  return jobs
}

/** CV Generation + Application stages, one job advert at a time. Returns a summary, or null if stopped. */
async function runApplications(jobs: JobAdvert[], signal: AbortSignal, rep: ReportBuilder): Promise<string | null> {
  await cvLibrary.purgeExpired().catch(() => undefined)
  const counts: Partial<Record<ApplyResult | 'no CV', number>> = {}
  for (const [i, job] of jobs.entries()) {
    if (!(await checkpoint(signal))) return null
    logStore.add('system', `Job ${i + 1}/${jobs.length}: ${job.company}${job.title ? ` — ${job.title}` : ''}`, job.url)
    const cvPath = await generateCv(job, signal, () => checkpoint(signal))
    if (signal.aborted) return null
    if (!cvPath) {
      counts['no CV'] = (counts['no CV'] ?? 0) + 1
      rep.result(job.url, 'no-cv')
      logStore.add('error', `Application skipped: no CV — ${job.company}`, job.url)
      continue
    }
    const result = await applyToJob(
      { url: job.url, label: job.company, cvPath, onFinish: (r, note) => rep.result(job.url, r, note) },
      signal,
      () => checkpoint(signal)
    )
    if (result === 'stopped' || signal.aborted) return null
    counts[result] = (counts[result] ?? 0) + 1
    if (result === 'submitted') await cvLibrary.removeAfterApplication(cvPath).catch(() => undefined)
  }
  return (
    `${jobs.length} job adverts: ` +
    Object.entries(counts)
      .map(([k, n]) => `${n} ${k}`)
      .join(', ')
  )
}

async function run(criteria: SearchCriteria, signal: AbortSignal, rep: ReportBuilder, source: JobSource): Promise<void> {
  let ok = false
  let summary: string | null = null
  try {
    if (!(await checkpoint(signal))) return
    const step1 = logStore.task('system', 'Step 1: Get the entry data')
    const { values, lists } = await getEntryData(criteria)
    step1.end()
    logStore.add('data', 'Entry data ready', describeValues(values))

    // Job Search stage splits here by the Dashboard "Job Search Process" choice (old saved data = AI-based).
    const process = criteria.searchProcess ?? 'ai'
    const sourceLabel = JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label
    logStore.add('system', `Job Search Process: ${searchProcessLabel(process)} · Where to look: ${sourceLabel}`)
    if (!jobSourceAllowed(source, process)) {
      logStore.add('error', `Workflow ended: ${sourceLabel} can only be searched with Database Search`)
      return
    }
    const jobs =
      process === 'database'
        ? await runDatabaseSearch(lists, signal, () => checkpoint(signal), source)
        : process === 'scripted'
          ? await runScriptedSearch(values, signal, () => checkpoint(signal), source)
          : await runAiSearch(values, signal, source)
    if (!jobs) return
    rep.jobs(jobs)
    summary = jobs.length ? await runApplications(jobs, signal, rep) : 'No job adverts found'
    ok = summary !== null
  } catch (err) {
    if (!signal.aborted) logStore.add('error', 'Workflow error', err instanceof Error ? err.message : String(err))
  } finally {
    if (!signal.aborted) {
      // Close any step still open after an error, then the workflow itself.
      logStore.endAll('failed')
      if (ok) workflowTask?.end('done', { details: summary ?? undefined })
      workflowTask = null
      void rep.finish(ok ? 'completed' : 'failed')
      if (report === rep) report = null
      abort = null
      startNext()
    }
  }
}

/** Starts the workflow for the next queued job title, or goes idle when the queue is empty. */
function startNext(): void {
  const jobTitle = queue.shift()
  if (!jobTitle || !baseCriteria) {
    queue = []
    baseCriteria = null
    setStatus('idle')
    return
  }
  const criteria: SearchCriteria = { ...baseCriteria, jobTitle }
  workflowTask = logStore.task(
    'system',
    `Workflow: "${jobTitle}" in ${criteria.location}`,
    queue.length ? `Queued next: ${queue.join(', ')}` : undefined
  )
  abort = new AbortController()
  report = startReport(criteria)
  void run(criteria, abort.signal, report, jobSource)
}

export const workflowController = {
  getStatus: (): WorkflowStatus => status,

  async start(criteria: SearchCriteria): Promise<WorkflowStatus> {
    if (status !== 'idle') return status
    // Old callers may send only jobTitle.
    const titles = (criteria.jobTitles?.length ? criteria.jobTitles : [criteria.jobTitle]).map((t) => t?.trim()).filter(Boolean)
    if (!titles.length) return status
    criteria = { ...criteria, jobTitles: titles }
    setStatus('running')
    jobSource = await workflowSettings.loadJobSource()
    if (status === 'idle') return status // stopped while loading
    void dashboardStore.save(criteria)
    logStore.add('data', 'Dashboard data saved', describe(criteria, jobSource))
    queue = [...titles]
    baseCriteria = criteria
    startNext()
    return status
  },

  enqueue(jobTitle: string): void {
    const t = jobTitle.trim()
    if (status === 'idle' || !t || queue.some((q) => q.toLowerCase() === t.toLowerCase())) return
    queue.push(t)
    logStore.add('system', `Job title queued: "${t}"`, `Queue: ${queue.join(', ')}`)
  },

  pause(): WorkflowStatus {
    if (status !== 'running') return status
    logStore.add('system', 'Workflow paused', 'Takes effect after the current step')
    return setStatus('paused')
  },

  resume(): WorkflowStatus {
    if (status !== 'paused') return status
    logStore.add('system', 'Workflow resumed')
    return setStatus('running')
  },

  stop(): WorkflowStatus {
    if (status === 'idle') return status
    abort?.abort()
    abort = null
    queue = []
    baseCriteria = null
    logStore.endAll('stopped')
    workflowTask = null
    logStore.add('system', 'Workflow stopped')
    void report?.finish('stopped')
    report = null
    return setStatus('idle')
  },

  onStatusChange(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
