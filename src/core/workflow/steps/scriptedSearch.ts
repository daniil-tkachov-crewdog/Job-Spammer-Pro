// Job Search stage, "Scripted" branch (Dashboard → Job Search Process = Scripted). Runs after step 1 "Get Entry Data":
// 2 "Identify job sources (AI)", 3 "Filter out potential job adverts" (code + AI check + AI keep decision), 4 "Verify them (AI)",
// 5 "Save the job advert pages" (logged; storage not built yet). Every step is logged.
import { logStore } from '../../logs/logStore'
import type { EntryValues } from './entryData'
import { identifyJobSources } from './jobSources'
import { filterJobAdverts } from './scriptedFilter'
import { verifyJobAdverts } from './scriptedVerify'

/** Returns true if the branch finished, false if it failed or was stopped. */
export async function runScriptedSearch(values: EntryValues, signal: AbortSignal, checkpoint: () => Promise<boolean>): Promise<boolean> {
  if (!(await checkpoint())) return false
  const step2 = logStore.task('system', 'Step 2: Identify job sources (AI)')
  const companies = await identifyJobSources(values, signal)
  if (signal.aborted) return false
  if (!companies) {
    step2.end('failed')
    logStore.add('error', 'Workflow ended: Identify job sources failed')
    return false
  }
  step2.end()

  if (!(await checkpoint())) return false
  const step3 = logStore.task('system', 'Step 3: Filter out potential job adverts', `${companies.length} companies — company websites only`)
  const filtered = await filterJobAdverts(companies, values, signal, checkpoint)
  if (signal.aborted) return false
  const potential = filtered.reduce((n, r) => n + r.candidates.length, 0)
  step3.end('done', { details: `${potential} potential job adverts from ${filtered.length}/${companies.length} companies` })

  if (!(await checkpoint())) return false
  const step4 = logStore.task('system', 'Step 4: Verify them (AI)', `${potential} pages`)
  const verified = await verifyJobAdverts(filtered, values, signal, checkpoint)
  if (signal.aborted) return false
  const total = verified.reduce((n, r) => n + r.jobs.length, 0)
  step4.end('done', { details: `${total} of ${potential} pages verified as job adverts` })

  if (!(await checkpoint())) return false
  const step5 = logStore.task('system', 'Step 5: Save the job advert pages')
  logStore.add(
    'data',
    `Scripted search done: ${total} job adverts from ${verified.filter((r) => r.jobs.length).length}/${companies.length} companies`,
    verified
      .filter((r) => r.jobs.length)
      .map((r) => `${r.company.name} (${r.jobs.length}):\n${r.jobs.map((j) => `${j.title} — ${j.location}\n${j.url}`).join('\n')}`)
      .join('\n\n') || 'No job adverts found'
  )
  step5.end('done', { details: 'Listed in the logs (saving to storage is not built yet)' })
  return true
}
