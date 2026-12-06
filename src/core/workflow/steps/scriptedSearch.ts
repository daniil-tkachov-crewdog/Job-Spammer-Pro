// Job Search stage, "Scripted" branch (Dashboard → Job Search Process = Scripted). Runs after step 1 "Get Entry Data":
// 2 "Identify job sources (AI)", 3 "Filter out potential job adverts" (code + AI check + AI keep decision), 4 "Verify them (AI)",
// 5 "Save the job advert pages" (saved to local storage, then handed to CV generation). Every step is logged.
// Where to look = Recruitment agencies: step 2 is "Identify recruitment agencies (AI)"; steps 3–5 run on the agencies' own websites.
import { logStore } from '../../logs/logStore'
import { jobStore, type JobAdvert } from '../../jobs/jobStore'
import type { EntryValues } from './entryData'
import type { JobSource } from '../../../shared/types'
import { jobSourceWords } from '../../../shared/options'
import { identifyJobSources } from './jobSources'
import { filterJobAdverts } from './scriptedFilter'
import { verifyJobAdverts } from './scriptedVerify'

/** Returns the job adverts found, or null if the branch failed or was stopped. */
export async function runScriptedSearch(
  values: EntryValues,
  signal: AbortSignal,
  checkpoint: () => Promise<boolean>,
  source: JobSource = 'companies'
): Promise<JobAdvert[] | null> {
  const w = jobSourceWords(source)
  const stepName = source === 'agencies' ? 'Identify recruitment agencies' : 'Identify job sources'
  if (!(await checkpoint())) return null
  const step2 = logStore.task('system', `Step 2: ${stepName} (AI)`)
  const companies = await identifyJobSources(values, signal, source)
  if (signal.aborted) return null
  if (!companies) {
    step2.end('failed')
    logStore.add('error', `Workflow ended: ${stepName} failed`)
    return null
  }
  step2.end()

  if (!(await checkpoint())) return null
  const step3 = logStore.task('system', 'Step 3: Filter out potential job adverts', `${companies.length} ${w.many} — ${w.one} websites only`)
  const filtered = await filterJobAdverts(companies, values, signal, checkpoint)
  if (signal.aborted) return null
  const potential = filtered.reduce((n, r) => n + r.candidates.length, 0)
  step3.end('done', { details: `${potential} potential job adverts from ${filtered.length}/${companies.length} ${w.many}` })

  if (!(await checkpoint())) return null
  const step4 = logStore.task('system', 'Step 4: Verify them (AI)', `${potential} pages`)
  const verified = await verifyJobAdverts(filtered, values, signal, checkpoint)
  if (signal.aborted) return null
  const total = verified.reduce((n, r) => n + r.jobs.length, 0)
  step4.end('done', { details: `${total} of ${potential} pages verified as job adverts` })

  if (!(await checkpoint())) return null
  const step5 = logStore.task('system', 'Step 5: Save the job advert pages')
  logStore.add(
    'data',
    `Scripted search done: ${total} job adverts from ${verified.filter((r) => r.jobs.length).length}/${companies.length} ${w.many}`,
    verified
      .filter((r) => r.jobs.length)
      .map((r) => `${r.company.name} (${r.jobs.length}):\n${r.jobs.map((j) => `${j.title} — ${j.location}\n${j.url}`).join('\n')}`)
      .join('\n\n') || 'No job adverts found'
  )
  const jobs: JobAdvert[] = verified.flatMap((r) => r.jobs.map((j) => ({ url: j.url, company: r.company.name, title: j.title, location: j.location })))
  const added = await jobStore.save(jobs)
  step5.end('done', { details: `${jobs.length} saved (${added} new)` })
  return jobs
}
