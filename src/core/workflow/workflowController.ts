// Start / pause / resume / stop state machine for the job-search workflow, and the step runner.
// Step 1 "Get the entry data", then the Job Search stage branches by the Dashboard "Job Search Process":
// - AI-based: 2 "Identify job sources", 3 "Run web search query" (careers pages in the Browser tab + AI).
// - Scripted: steps/scriptedSearch.ts.
// Every step writes its progress to the logs.
// Pause takes effect between steps; Stop also cancels a running AI request.
import type { SearchCriteria, WorkflowStatus } from '../../shared/types'
import { logStore, type LogTask } from '../logs/logStore'
import { dashboardStore } from './dashboardStore'
import { describeValues, getEntryData, type EntryValues } from './steps/entryData'
import { identifyJobSources } from './steps/jobSources'
import { runScriptedSearch } from './steps/scriptedSearch'
import { runWebSearch } from './steps/webSearch'

const list = (items: string[]): string => (items.length ? items.join(', ') : '—')

/** Human-readable, one field per line. */
function describe(c: SearchCriteria): string {
  return [
    `Job title: ${c.jobTitle}`,
    `Location: ${c.location}`,
    `Companies: ${list(c.companies)}`,
    `Job type: ${list(c.jobTypes)}`,
    `Seniority: ${list(c.seniority)}`,
    `Business sector: ${c.sector?.trim() || '—'}`,
    `Companies to find: ${c.companyCount}`,
    `Job Search Process: ${c.searchProcess === 'scripted' ? 'Scripted' : 'AI-based'}`
  ].join('\n')
}

type Listener = (status: WorkflowStatus) => void

let status: WorkflowStatus = 'idle'
let abort: AbortController | null = null
let workflowTask: LogTask | null = null
let resumeWaiter: (() => void) | null = null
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

/** Job Search stage, "AI-based" branch: AI picks companies, then their careers pages are read. Returns true on success. */
async function runAiSearch(values: EntryValues, signal: AbortSignal): Promise<boolean> {
  if (!(await checkpoint(signal))) return false
  const step2 = logStore.task('system', 'Step 2: Identify job sources')
  const companies = await identifyJobSources(values, signal)
  if (signal.aborted) return false
  if (!companies) {
    step2.end('failed')
    logStore.add('error', 'Workflow ended: Identify job sources failed')
    return false
  }
  step2.end()

  if (!(await checkpoint(signal))) return false
  const step3 = logStore.task('system', 'Step 3: Run web search query', `${companies.length} careers pages — watch them in the Browser tab`)
  const results = await runWebSearch(companies, values, signal, () => checkpoint(signal))
  if (signal.aborted) return false
  step3.end()
  const total = results.reduce((n, r) => n + r.links.length, 0)
  logStore.add(
    'data',
    `Web search done: ${total} job adverts from ${results.length}/${companies.length} companies`,
    results
      .filter((r) => r.links.length)
      .map((r) => `${r.company.name} (${r.links.length}):\n${r.links.join('\n')}`)
      .join('\n\n') || 'No job adverts found'
  )
  return true
}

async function run(criteria: SearchCriteria, signal: AbortSignal): Promise<void> {
  let ok = false
  try {
    if (!(await checkpoint(signal))) return
    const step1 = logStore.task('system', 'Step 1: Get the entry data')
    const { values } = await getEntryData(criteria)
    step1.end()
    logStore.add('data', 'Entry data ready', describeValues(values))

    // Job Search stage splits here by the Dashboard "Job Search Process" choice (old saved data = AI-based).
    const scripted = criteria.searchProcess === 'scripted'
    logStore.add('system', `Job Search Process: ${scripted ? 'Scripted' : 'AI-based'}`)
    ok = scripted ? await runScriptedSearch(values, signal, () => checkpoint(signal)) : await runAiSearch(values, signal)
  } catch (err) {
    if (!signal.aborted) logStore.add('error', 'Workflow error', err instanceof Error ? err.message : String(err))
  } finally {
    if (!signal.aborted) {
      // Close any step still open after an error, then the workflow itself.
      logStore.endAll('failed')
      if (ok) workflowTask?.end('done', { details: 'Next steps (analyse, save) are not built yet.' })
      workflowTask = null
      abort = null
      setStatus('idle')
    }
  }
}

export const workflowController = {
  getStatus: (): WorkflowStatus => status,

  start(criteria: SearchCriteria): WorkflowStatus {
    if (status !== 'idle') return status
    void dashboardStore.save(criteria)
    logStore.add('data', 'Dashboard data saved', describe(criteria))
    workflowTask = logStore.task('system', `Workflow: "${criteria.jobTitle}" in ${criteria.location}`)
    abort = new AbortController()
    setStatus('running')
    void run(criteria, abort.signal)
    return status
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
    logStore.endAll('stopped')
    workflowTask = null
    logStore.add('system', 'Workflow stopped')
    return setStatus('idle')
  },

  onStatusChange(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
