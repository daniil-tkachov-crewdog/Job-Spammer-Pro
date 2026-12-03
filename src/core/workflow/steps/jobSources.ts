// Step 2 "Identify job sources": fills the AI prompt from the entry data, asks the AI for companies,
// and parses the JSON answer into a list of { name, domain }.
import { aiClient } from '../../ai/aiClient'
import { logStore } from '../../logs/logStore'
import { workflowSettings } from '../workflowSettings'
import { fillTemplate, type EntryValues } from './entryData'

export interface Company {
  name: string
  domain: string
  /** Direct careers/jobs page URL ('' if the AI gave none). */
  careersUrl: string
}

function parseCompanies(output: string): Company[] {
  // Web-search answers can wrap the JSON in extra text, so take the outermost [...] block.
  const start = output.indexOf('[')
  const end = output.lastIndexOf(']')
  const json = start >= 0 && end > start ? output.slice(start, end + 1) : output
  const data = JSON.parse(json) as unknown
  if (!Array.isArray(data)) throw new Error('AI answer is not a JSON list')
  return data
    .filter((c): c is Company => typeof c?.name === 'string' && typeof c?.domain === 'string')
    .map((c) => ({
      name: c.name.trim(),
      domain: c.domain.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
      careersUrl: typeof c.careersUrl === 'string' ? c.careersUrl.trim() : ''
    }))
}

/** Returns the companies, or null if the step failed (the error is already logged). */
export async function identifyJobSources(values: EntryValues, signal: AbortSignal): Promise<Company[] | null> {
  const prompt = fillTemplate(await workflowSettings.loadText('jobSourcesPrompt'), values)

  const task = logStore.task('ai', 'AI task: Identify job sources', prompt)
  let output: string
  try {
    const res = await aiClient.ask(prompt, signal)
    output = res.output
    task.end('done')
    logStore.add('ai', `AI output (${res.model}${res.webSearch ? ', web search on' : ''})`, output)
  } catch (err) {
    if (signal.aborted) return null
    task.end('failed')
    logStore.add('error', 'AI task failed: Identify job sources', err instanceof Error ? err.message : String(err))
    return null
  }

  try {
    const companies = parseCompanies(output)
    if (!companies.length) throw new Error('No companies with name + domain in the answer')
    logStore.add('data', `Job sources identified: ${companies.length} companies`, companies.map((c) => `${c.name} — ${c.domain} — ${c.careersUrl || 'no careers page'}`).join('\n'))
    return companies
  } catch (err) {
    logStore.add('error', 'Could not read the AI answer', err instanceof Error ? err.message : String(err))
    return null
  }
}
