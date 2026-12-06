// Dashboard "Suggest job titles": asks the AI for 3–5 other names of the same job(s) as the titles already entered
// (e.g. "Web developer" → "Front-end developer"). The answer is forced JSON; titles already entered are dropped.
import { aiClient, type JsonFormat } from './aiClient'
import { logStore } from '../logs/logStore'

const FORMAT: JsonFormat = {
  name: 'titles',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['titles'],
    properties: { titles: { type: 'array', items: { type: 'string' } } }
  }
}

export async function suggestJobTitles(titles: string[]): Promise<string[]> {
  const given = titles.map((t) => t.trim()).filter(Boolean)
  if (!given.length) return []
  const prompt =
    `Job titles a candidate is searching for: ${given.map((t) => `"${t}"`).join(', ')}.\n` +
    'Suggest 3 to 5 other job titles that employers use for the same kind of job (alternative names / variants of the same role, ' +
    'e.g. "Web developer" → "Front-end developer"). Do not repeat the given titles. Do not add seniority words. ' +
    'Answer as JSON: {"titles": ["..."]}.'
  const task = logStore.task('ai', `AI task: suggest job titles for ${given.join(', ')}`, prompt)
  try {
    const res = await aiClient.ask(prompt, undefined, FORMAT, { webSearch: false })
    task.end('done')
    logStore.add('ai', `AI output (${res.model}): job title suggestions`, res.output)
    const data = JSON.parse(res.output.slice(res.output.indexOf('{'), res.output.lastIndexOf('}') + 1)) as { titles?: unknown }
    const have = new Set(given.map((t) => t.toLowerCase()))
    const out: string[] = []
    for (const t of Array.isArray(data.titles) ? data.titles : []) {
      const title = String(t).trim()
      if (title && !have.has(title.toLowerCase())) {
        have.add(title.toLowerCase())
        out.push(title)
      }
    }
    return out.slice(0, 5)
  } catch (err) {
    task.end('failed')
    const msg = err instanceof Error ? err.message : String(err)
    logStore.add('error', 'AI task failed: suggest job titles', msg)
    throw new Error(msg)
  }
}
