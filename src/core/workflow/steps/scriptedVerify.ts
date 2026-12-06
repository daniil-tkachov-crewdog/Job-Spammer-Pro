// Scripted branch, step 4 "Verify them (AI)": one AI call per company with only the pages the filter kept
// (URL + page title + short snippet). The answer is forced JSON; only URLs that were sent are accepted.
import { aiClient, type JsonFormat } from '../../ai/aiClient'
import { logStore } from '../../logs/logStore'
import { workflowSettings } from '../workflowSettings'
import { fillTemplate, type EntryValues } from './entryData'
import type { Company } from './jobSources'
import type { FilterResult } from './scriptedFilter'

export interface VerifiedJob {
  url: string
  title: string
  location: string
}

export interface VerifyResult {
  company: Company
  jobs: VerifiedJob[]
}

const JOBS_FORMAT: JsonFormat = {
  name: 'jobs',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['jobs'],
    properties: {
      jobs: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['url', 'title', 'location'],
          properties: { url: { type: 'string' }, title: { type: 'string' }, location: { type: 'string' } }
        }
      }
    }
  }
}

function parseJobs(output: string, sent: Set<string>): VerifiedJob[] {
  const start = output.indexOf('{')
  const end = output.lastIndexOf('}')
  const data = JSON.parse(start >= 0 && end > start ? output.slice(start, end + 1) : output) as { jobs?: unknown }
  if (!Array.isArray(data.jobs)) throw new Error('AI answer has no "jobs" list')
  const seen = new Set<string>()
  return data.jobs.flatMap((j: Partial<VerifiedJob>) => {
    const url = typeof j?.url === 'string' ? j.url.trim() : ''
    if (!sent.has(url) || seen.has(url)) return []
    seen.add(url)
    return [{ url, title: String(j.title ?? '').trim(), location: String(j.location ?? '').trim() }]
  })
}

export async function verifyJobAdverts(
  filtered: FilterResult[],
  values: EntryValues,
  signal: AbortSignal,
  checkpoint: () => Promise<boolean>
): Promise<VerifyResult[]> {
  const template = await workflowSettings.loadText('verifyJobsPrompt')
  const opts = await workflowSettings.loadAiOptions('verifyJobsPrompt')
  const results: VerifyResult[] = []

  for (const { company, candidates } of filtered) {
    if (!(await checkpoint())) break
    if (!candidates.length) {
      logStore.add('ai-match', `Nothing to verify: ${company.name}`, 'The filter kept no pages')
      continue
    }
    const pages = candidates.map((c, i) => `[${i + 1}] URL: ${c.url}\nTitle: ${c.pageTitle || '(none)'}\nText: ${c.snippet}`).join('\n\n')
    const prompt = fillTemplate(template, { ...values, COMPANY_NAME: company.name, COMPANY_DOMAIN: company.domain, PAGES: pages })
    const task = logStore.task('ai', `AI task: verify ${candidates.length} pages — ${company.name}`, prompt)
    try {
      const res = await aiClient.ask(prompt, signal, JOBS_FORMAT, { model: opts.model || undefined, webSearch: opts.webSearch ?? undefined })
      task.end('done')
      logStore.add('ai', `AI output (${res.model}${res.webSearch ? ', web search on' : ''}): ${company.name}`, res.output)
      const jobs = parseJobs(res.output, new Set(candidates.map((c) => c.url)))
      results.push({ company, jobs })
      logStore.add(
        'ai-match',
        `${jobs.length}/${candidates.length} job adverts verified: ${company.name}`,
        jobs.map((j) => `${j.title} — ${j.location}\n${j.url}`).join('\n\n') || 'None matched'
      )
    } catch (err) {
      if (signal.aborted) break
      task.end('failed')
      logStore.add('error', `AI task failed: verify job adverts — ${company.name}`, err instanceof Error ? err.message : String(err))
    }
  }
  return results
}
