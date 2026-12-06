// Step 2 "Identify job sources": fills the AI prompt from the entry data, asks the AI for companies,
// and parses the JSON answer into a list of { name, domain }. If the Dashboard "Company name" field has
// companies, the AI finds the websites of those companies instead of picking companies itself.
// Where to look = Recruitment agencies: the same step as "Identify recruitment agencies" — the AI picks (or, with names
// in the Dashboard "Agency name" field, finds) staffing agencies' own websites; any job-listing / social site the AI
// still returns is dropped in code and logged.
import { aiClient, type JsonFormat } from '../../ai/aiClient'
import { logStore } from '../../logs/logStore'
import { GIVEN_AGENCIES_PROMPT_TEMPLATE, GIVEN_COMPANIES_PROMPT_TEMPLATE } from '../../../shared/prompts'
import { jobSourceWords } from '../../../shared/options'
import type { JobSource } from '../../../shared/types'
import { workflowSettings } from '../workflowSettings'
import { fillTemplate, type EntryValues } from './entryData'

export interface Company {
  name: string
  domain: string
  /** Direct careers/jobs page URL ('' if the AI gave none). */
  careersUrl: string
}

/** Forces the answer to be {"companies": [...]} JSON (OpenAI structured output). */
const COMPANIES_FORMAT: JsonFormat = {
  name: 'companies',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['companies'],
    properties: {
      companies: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'domain', 'careersUrl'],
          properties: { name: { type: 'string' }, domain: { type: 'string' }, careersUrl: { type: 'string' } }
        }
      }
    }
  }
}

/** Finds the JSON in the answer: whole text, a ```json block, or the first balanced {...} / [...] block. */
function extractJson(output: string): unknown {
  const tries: string[] = [output.trim()]
  const fenced = output.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) tries.push(fenced[1].trim())
  for (const open of ['{', '[']) {
    const block = balancedBlock(output, open)
    if (block) tries.push(block)
  }
  for (const t of tries) {
    try {
      return JSON.parse(t)
    } catch {
      /* try the next candidate */
    }
  }
  throw new Error('No valid JSON found in the AI answer')
}

function balancedBlock(text: string, open: string): string | null {
  const close = open === '{' ? '}' : ']'
  const start = text.indexOf(open)
  if (start < 0) return null
  let depth = 0
  let inStr = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inStr) {
      if (ch === '\\') i++
      else if (ch === '"') inStr = false
    } else if (ch === '"') inStr = true
    else if (ch === open) depth++
    else if (ch === close && --depth === 0) return text.slice(start, i + 1)
  }
  return null
}

function cleanDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[‐-―−]/g, '-') // non-ASCII hyphens
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/^www\./, '')
}

/** Keeps careersUrl only if it is on the company's own domain (or a subdomain of it); otherwise ''. */
function cleanCareersUrl(raw: string, domain: string): string {
  const url = raw.trim()
  if (!url) return ''
  let host: string
  try {
    host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
  return host === domain || host.endsWith(`.${domain}`) ? url : ''
}

function parseCompanies(output: string): Company[] {
  const data = extractJson(output)
  const list = Array.isArray(data) ? data : (data as { companies?: unknown })?.companies
  if (!Array.isArray(list)) throw new Error('AI answer has no list of companies')
  const byDomain = new Map<string, Company>()
  for (const c of list) {
    if (typeof c?.name !== 'string' || typeof c?.domain !== 'string') continue
    const name = c.name.trim()
    const domain = cleanDomain(c.domain)
    if (!name || !domain || /confidential/i.test(name) || domain.includes('confidential')) continue
    const careersUrl = typeof c.careersUrl === 'string' ? cleanCareersUrl(c.careersUrl, domain) : ''
    const prev = byDomain.get(domain)
    if (prev) {
      // Duplicate company: keep the first, but take a careers URL from the copy if the first has none.
      if (!prev.careersUrl) prev.careersUrl = careersUrl
      continue
    }
    byDomain.set(domain, { name, domain, careersUrl })
  }
  return [...byDomain.values()]
}

/** Banned in agencies mode: job-listing sites, professional / social networks and search engines — never an agency's own site. */
const BANNED_HOST =
  /(^|\.)(linkedin|indeed|glassdoor|reed|totaljobs|cv-library|cvlibrary|monster|ziprecruiter|simplyhired|careerbuilder|adzuna|jooble|talent|jobsite|jobserve|caterer|cwjobs|guardianjobs|workcircle|careerjet|neuvoo|jobrapido|jobtome|whatjobs|lensa|dice|hired|wellfound|angel|otta|welcometothejungle|seek|jora|naukri|stepstone|xing|totaljobsgroup|google|bing|yahoo|duckduckgo|facebook|twitter|x|instagram|youtube|tiktok|reddit|gumtree|craigslist|upwork|fiverr|freelancer)\.[a-z.]+$/i

/** Agencies mode: splits the AI answer into allowed agency websites and banned sites (with the reason). */
function dropBanned(list: Company[]): { kept: Company[]; dropped: string[] } {
  const kept: Company[] = []
  const dropped: string[] = []
  for (const c of list) {
    if (BANNED_HOST.test(c.domain)) dropped.push(`${c.name} — ${c.domain}: job-listing, social or search site, not an agency's own website`)
    else kept.push(c)
  }
  return { kept, dropped }
}

const foundListeners = new Set<(companies: Company[]) => void>()

/** Fires each time "Identify job sources" succeeds, with its companies (used by the workflow report). */
export function onJobSourcesFound(cb: (companies: Company[]) => void): () => void {
  foundListeners.add(cb)
  return () => foundListeners.delete(cb)
}

/** True when the Dashboard "Company name" field has companies (and the field is used in the entry data). */
export const hasGivenCompanies = (values: EntryValues): boolean => !!values.COMPANIES && values.COMPANIES !== 'any'

/**
 * Returns the companies, or null if the step failed (the error is already logged).
 * With companies in the Dashboard "Company name" field, the AI finds those companies' websites;
 * otherwise it picks {COMPANY_COUNT} companies from the "Identify job sources" prompt.
 */
export async function identifyJobSources(values: EntryValues, signal: AbortSignal, source: JobSource = 'companies'): Promise<Company[] | null> {
  const agencies = source === 'agencies'
  const w = jobSourceWords(source)
  const stepName = agencies ? 'Identify recruitment agencies' : 'Identify job sources'
  const given = hasGivenCompanies(values)
  const template = agencies
    ? given
      ? GIVEN_AGENCIES_PROMPT_TEMPLATE
      : await workflowSettings.loadText('agencySourcesPrompt')
    : given
      ? GIVEN_COMPANIES_PROMPT_TEMPLATE
      : await workflowSettings.loadText('jobSourcesPrompt')
  const prompt = fillTemplate(template, values)

  const task = logStore.task('ai', given ? `AI task: Find the websites of ${values.COMPANIES}` : `AI task: ${stepName}`, prompt)
  let output: string
  try {
    const opts = agencies ? await workflowSettings.loadAiOptions('agencySourcesPrompt') : null
    const res = await aiClient.ask(prompt, signal, COMPANIES_FORMAT, { model: opts?.model || undefined, webSearch: opts?.webSearch ?? undefined })
    output = res.output
    task.end('done')
    logStore.add('ai', `AI output (${res.model}${res.webSearch ? ', web search on' : ''})`, output)
  } catch (err) {
    if (signal.aborted) return null
    task.end('failed')
    logStore.add('error', `AI task failed: ${stepName}`, err instanceof Error ? err.message : String(err))
    return null
  }

  try {
    let companies = parseCompanies(output)
    if (agencies) {
      const { kept, dropped } = dropBanned(companies)
      if (dropped.length) logStore.add('error', `Dropped ${dropped.length} banned sites from the AI answer`, dropped.join('\n'))
      companies = kept
    }
    if (!companies.length) throw new Error(`No ${w.many} with name + domain in the answer`)
    logStore.add('data', `${agencies ? 'Recruitment agencies' : 'Job sources'} identified: ${companies.length} ${w.many}`, companies.map((c) => `${c.name} — ${c.domain} — ${c.careersUrl || 'no careers page'}`).join('\n'))
    foundListeners.forEach((l) => l(companies))
    return companies
  } catch (err) {
    logStore.add('error', 'Could not read the AI answer', err instanceof Error ? err.message : String(err))
    return null
  }
}
