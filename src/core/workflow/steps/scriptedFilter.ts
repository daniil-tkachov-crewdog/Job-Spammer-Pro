// Scripted branch, step 3 "Filter out potential job adverts". Company's own domain only (and its subdomains).
// Inner steps (their settings: Settings → Workflow → this step). For each company:
// 1. Collect URLs: job-looking URLs from the sitemap(s) and every link on the careers page (Browser tab if the page is
//    built by JavaScript). Junk URLs (terms, privacy, files…) dropped. Max "Collect URLs per company".
// 2. AI check: one AI call with the collected URLs; keeps only URLs that (most likely) lead to career pages.
// 3. Read each page: GET each kept URL (N at a time, with a wait limit). Links one level deeper from job-looking
//    pages go through the AI check and are read too.
// 4. Decide whether to keep each page: AI calls (up to 20 pages each) with the URL, title and text of each page read.
// Every step is logged; every page is listed with its result.
import { aiClient, type JsonFormat } from '../../ai/aiClient'
import { browserController } from '../../browser/browserController'
import { logStore } from '../../logs/logStore'
import type { AiCallSettings } from '../../../shared/types'
import { workflowSettings } from '../workflowSettings'
import { fillTemplate, type EntryValues } from './entryData'
import type { Company } from './jobSources'
import { collectLinks, settle } from './webSearch'

export interface Candidate {
  url: string
  /** Page <title> or JobPosting title. */
  pageTitle: string
  /** Short text around the job title, for the AI check. */
  snippet: string
}

export interface FilterResult {
  company: Company
  candidates: Candidate[]
}

const MAX_SITEMAPS = 10
/** Pages whose GET text is (almost) empty are read in the Browser tab instead, up to this many per company. */
const MAX_BROWSER_PAGES = 20
const EMPTY_TEXT_CHARS = 300
const SNIPPET_CHARS = 800
/** Text of each page sent to the "keep" AI call. */
const PAGE_TEXT_CHARS = 1500
/** Pages per "keep" AI call. */
const KEEP_BATCH = 20
/** AI check + read rounds (round 2+ only has links found one level deeper). */
const MAX_ROUNDS = 3

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

const JOB_URL_RE = /(job|career|vacanc|position|opening|role|recruit|hiring|opportunit)/i
export const JUNK_URL_RE =
  /(terms|privacy|cookie|legal|polic|accessibility|sitemap|login|log-in|signin|sign-in|register|signup|sign-up|blog|news|press|investor|modern-slavery|contact|about-us)/i
export const FILE_RE = /\.(pdf|docx?|xlsx?|pptx?|zip|jpe?g|png|gif|svg|webp|ico|mp4|mp3|css|js|json|xml|rss|txt)$/i
const STOP_WORDS = new Set(['and', 'or', 'of', 'the', 'a', 'an', 'to', 'for', 'in', 'at', '&', '-', '/'])

const URLS_FORMAT: JsonFormat = {
  name: 'urls',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['urls'],
    properties: { urls: { type: 'array', items: { type: 'string' } } }
  }
}

type PageResult =
  | { status: 'kept'; candidate: Candidate }
  | { status: 'not career page' | 'not kept by AI' | 'not html' | 'failed'; note?: string }

/** A page read in inner step 3, waiting for the AI decision. */
interface PageRead {
  url: string
  title: string
  /** Google job data (title — location), if the page has it. */
  jobData: string
  text: string
}

// ---------- helpers ----------

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err))

function onDomain(url: URL, domain: string): boolean {
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  return host === domain || host.endsWith(`.${domain}`)
}

/** Normalised absolute URL on the company's domain, or null if it is off-domain / junk / a file. */
function cleanUrl(raw: string, base: string, domain: string): string | null {
  let u: URL
  try {
    u = new URL(raw.trim(), base)
  } catch {
    return null
  }
  if (!/^https?:$/.test(u.protocol) || !onDomain(u, domain)) return null
  if (JUNK_URL_RE.test(u.pathname) || FILE_RE.test(u.pathname)) return null
  u.hash = ''
  return u.href
}

async function get(url: string, signal: AbortSignal, timeoutMs: number): Promise<{ html: string; type: string }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return { html: await res.text(), type: res.headers.get('content-type') ?? '' }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(Number(n)))
}

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()
}

export function pageTitleOf(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : ''
}

function hrefsOf(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi)].map((m) => decodeEntities(m[1]))
}

/** Google's job data (schema.org JobPosting) from the page, if any. */
export function jobPostingOf(html: string): { title: string; location: string } | null {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown
    try {
      data = JSON.parse(m[1].trim())
    } catch {
      continue
    }
    const stack: unknown[] = [data]
    while (stack.length) {
      const node = stack.pop()
      if (Array.isArray(node)) stack.push(...node)
      else if (node && typeof node === 'object') {
        const o = node as Record<string, unknown>
        const type = o['@type']
        if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) {
          return { title: String(o.title ?? ''), location: JSON.stringify(o.jobLocation ?? '') + ' ' + JSON.stringify(o.applicantLocationRequirements ?? '') + ' ' + String(o.jobLocationType ?? '') }
        }
        if (o['@graph']) stack.push(o['@graph'])
      }
    }
  }
  return null
}

/** Index of the first job title word in the text if every meaningful title word is present, else -1. Empty title = 0. */
export function titleMatcher(jobTitle: string): (text: string) => number {
  const words = jobTitle
    .toLowerCase()
    .split(/[\s,/&()-]+/)
    .filter((w) => w && !STOP_WORDS.has(w))
  if (!words.length) return () => 0
  const res = words.map((w) => new RegExp(`\\b${escapeRe(w)}`, 'i'))
  const first = new RegExp(`\\b${escapeRe(words[0])}`, 'i')
  return (text) => (res.every((r) => r.test(text)) ? Math.max(0, text.search(first)) : -1)
}

/** `chars` of text starting a little before the job title (or from the start if the title is not found). */
function snippetOf(text: string, titleAt: (t: string) => number, chars: number): string {
  const at = Math.max(0, titleAt(text))
  const start = Math.max(0, at - 200)
  return text.slice(start, start + chars)
}

const used = (v: string | undefined): string => (v && v !== 'any' ? v : '')

/** Runs `fn` over `items`, `limit` at a time. Stops starting new items once `signal` is aborted. */
export async function pool<T>(items: T[], limit: number, signal: AbortSignal, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length && !signal.aborted) await fn(items[next++])
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}

/** AI call that returns a list of URLs; only URLs that were sent are accepted. Null if the call failed. */
async function askForUrls(
  name: string,
  company: Company,
  ai: AiCallSettings,
  prompt: string,
  sent: string[],
  signal: AbortSignal
): Promise<Set<string> | null> {
  const task = logStore.task('ai', `AI task: ${name} — ${company.name}`, prompt)
  try {
    const res = await aiClient.ask(prompt, signal, URLS_FORMAT, { model: ai.model, webSearch: ai.webSearch })
    task.end('done')
    logStore.add('ai', `AI output (${res.model}${res.webSearch ? ', web search on' : ''}): ${name} — ${company.name}`, res.output)
    const start = res.output.indexOf('{')
    const end = res.output.lastIndexOf('}')
    const data = JSON.parse(start >= 0 && end > start ? res.output.slice(start, end + 1) : res.output) as { urls?: unknown }
    if (!Array.isArray(data.urls)) throw new Error('AI answer has no "urls" list')
    const allowed = new Set(sent)
    return new Set(data.urls.map((u) => String(u).trim()).filter((u) => allowed.has(u)))
  } catch (err) {
    if (signal.aborted) return null
    task.end('failed')
    logStore.add('error', `AI task failed: ${name} — ${company.name}`, errText(err))
    return null
  }
}

// ---------- 1. URL collection ----------

/** Job-looking page URLs from robots.txt sitemaps and /sitemap.xml (sitemap index files are followed). */
async function sitemapUrls(company: Company, careersUrl: string, signal: AbortSignal, timeoutMs: number): Promise<string[]> {
  const roots = new Set<string>([`https://${company.domain}`])
  try {
    roots.add(new URL(careersUrl).origin)
  } catch {
    /* no careers URL */
  }
  const queue: string[] = []
  for (const root of roots) {
    queue.push(`${root}/sitemap.xml`)
    try {
      const { html } = await get(`${root}/robots.txt`, signal, timeoutMs)
      for (const m of html.matchAll(/^\s*sitemap:\s*(\S+)/gim)) queue.push(m[1])
    } catch {
      /* no robots.txt */
    }
  }

  const seen = new Set<string>()
  const pages = new Set<string>()
  let read = 0
  while (queue.length && read < MAX_SITEMAPS && !signal.aborted) {
    const sm = queue.shift()!
    if (seen.has(sm)) continue
    seen.add(sm)
    let xml: string
    try {
      xml = (await get(sm, signal, timeoutMs)).html
      read++
    } catch {
      continue
    }
    const locs = [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => decodeEntities(m[1]))
    if (/<sitemapindex/i.test(xml)) {
      // Job-looking child sitemaps first.
      locs.sort((a, b) => Number(JOB_URL_RE.test(b)) - Number(JOB_URL_RE.test(a))).forEach((l) => queue.push(l))
    } else {
      for (const l of locs) {
        const clean = cleanUrl(l, sm, company.domain)
        if (clean && JOB_URL_RE.test(new URL(clean).pathname)) pages.add(clean)
      }
    }
  }
  logStore.add(
    'search',
    `Sitemap: ${pages.size} job-looking URLs — ${company.name}`,
    `${read} sitemap file${read === 1 ? '' : 's'} read\n${[...pages].join('\n') || 'None'}`
  )
  return [...pages]
}

/** Links on the careers page: GET first; Browser tab if the page is built by JavaScript. */
async function careersPageLinks(company: Company, careersUrl: string, signal: AbortSignal, timeoutMs: number): Promise<string[]> {
  const fromLinks = (raw: string[], base: string): string[] => [
    ...new Set(raw.map((h) => cleanUrl(h, base, company.domain)).filter((u): u is string => !!u))
  ]

  let links: string[] = []
  try {
    const { html } = await get(careersUrl, signal, timeoutMs)
    links = fromLinks(hrefsOf(html), careersUrl)
    logStore.add('search', `Careers page read (GET): ${links.length} links — ${company.name}`, `${careersUrl}\n\n${links.join('\n') || 'No links'}`)
  } catch (err) {
    logStore.add('error', `Careers page GET failed: ${company.name}`, `${careersUrl}\n${errText(err)}`)
  }
  if (links.length >= 5 || signal.aborted) return links

  // Almost no links: the job list is probably built by JavaScript → read it in the Browser tab.
  const task = logStore.task('search', `Careers page read in Browser tab (JavaScript page) — ${company.name}`, careersUrl)
  try {
    const res = await collectLinks(careersUrl, signal)
    const more = fromLinks(res.links.map((l) => l.url), careersUrl)
    links = [...new Set([...links, ...more])]
    task.end('done', { details: `${careersUrl}\n${res.pages} page${res.pages === 1 ? '' : 's'} read, ${more.length} links\n\n${more.join('\n')}` })
  } catch (err) {
    task.end('failed', { details: `${careersUrl}\n${errText(err)}` })
  }
  return links
}

// ---------- 3. page reading ----------

async function browserText(url: string, signal: AbortSignal): Promise<string> {
  await browserController.navigate(url)
  await settle(signal)
  return browserController.run<string>(`document.body ? document.body.innerText : ''`)
}

/** The Browser tab can show one page at a time: browser reads run one after another. */
let browserChain: Promise<unknown> = Promise.resolve()
function browserQueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = browserChain.then(fn, fn)
  browserChain = run.catch(() => undefined)
  return run
}

// ---------- main ----------

export async function filterJobAdverts(
  companies: Company[],
  values: EntryValues,
  signal: AbortSignal,
  checkpoint: () => Promise<boolean>
): Promise<FilterResult[]> {
  const s = await workflowSettings.loadFilter()
  const maxUrls = Math.max(1, Math.round(s.maxUrls))
  const timeoutMs = Math.max(1, s.timeoutSec) * 1000
  const concurrency = Math.max(1, Math.round(s.concurrency))
  const titleAt = titleMatcher(used(values.JOB_TITLE))
  const aiLabel = (ai: AiCallSettings): string => `model ${ai.model || 'AI connectors default'}, web search ${ai.webSearch ? 'on' : 'off'}`
  logStore.add(
    'system',
    'Filter settings',
    [
      `1. Collect URLs: max ${maxUrls} per company, company's own domain only`,
      `2. AI check (career pages only): ${aiLabel(s.aiCheck)}`,
      `3. Read each page: ${concurrency} at a time, wait ${timeoutMs / 1000}s`,
      `4. Decide whether to keep each page (AI): ${aiLabel(s.aiKeep)}`
    ].join('\n')
  )

  const results: FilterResult[] = []
  for (const [i, company] of companies.entries()) {
    if (!(await checkpoint())) break
    const label = `${i + 1}/${companies.length}: ${company.name}`
    const careersUrl = company.careersUrl ? (/^https?:\/\//i.test(company.careersUrl) ? company.careersUrl : `https://${company.careersUrl}`) : ''
    const task = logStore.task('search', `Filter ${label}`, careersUrl || company.domain)
    const vars = { ...values, COMPANY_NAME: company.name, COMPANY_DOMAIN: company.domain }

    // 1. Collect URLs.
    const depth = new Map<string, number>()
    const add = (urls: string[], d: number): void => {
      for (const u of urls) if (!depth.has(u) && depth.size < maxUrls) depth.set(u, d)
    }
    if (careersUrl) add(await careersPageLinks(company, careersUrl, signal, timeoutMs), 1)
    else logStore.add('error', `No careers page: ${company.name}`, 'Only the sitemap is used')
    if (signal.aborted) break
    add(await sitemapUrls(company, careersUrl, signal, timeoutMs), 2)
    if (signal.aborted) break
    logStore.add('data', `${depth.size} URLs collected — ${company.name}`, [...depth.keys()].join('\n') || 'None')

    const checked = new Map<string, PageResult>()
    const pages: PageRead[] = []
    const aiChecked = new Set<string>()
    let browserPages = 0

    // 3. Read one page; on level-1 job-looking pages queue their links as level 2 (they go through the AI check too).
    const readPage = async (url: string): Promise<void> => {
      let html = ''
      let text = ''
      try {
        const res = await get(url, signal, timeoutMs)
        if (!/html|xml/i.test(res.type) && res.type) {
          checked.set(url, { status: 'not html', note: res.type })
          return
        }
        html = res.html
        text = htmlToText(html)
      } catch (err) {
        if (signal.aborted) return
        checked.set(url, { status: 'failed', note: errText(err) })
        return
      }

      if (depth.get(url) === 1 && JOB_URL_RE.test(new URL(url).pathname)) {
        const before = depth.size
        add(hrefsOf(html).map((h) => cleanUrl(h, url, company.domain)).filter((u): u is string => !!u), 2)
        if (depth.size > before) logStore.add('link', `+${depth.size - before} links one level deeper — ${company.name}`, url)
      }

      // Empty text from GET on a job-looking URL: read it in the Browser tab (one at a time, capped).
      if (text.length < EMPTY_TEXT_CHARS && JOB_URL_RE.test(new URL(url).pathname) && browserPages < MAX_BROWSER_PAGES) {
        browserPages++
        const t = logStore.task('search', `Page read in Browser tab (JavaScript page) — ${company.name}`, url)
        try {
          text = (await browserQueue(() => browserText(url, signal))).replace(/\s+/g, ' ').trim()
          t.end('done', { details: `${url}\n${text.length} characters` })
        } catch (err) {
          t.end('failed', { details: `${url}\n${errText(err)}` })
        }
      }

      const jp = jobPostingOf(html)
      pages.push({ url, title: jp?.title || pageTitleOf(html), jobData: jp ? `${jp.title} — ${jp.location}` : '', text })
    }

    // 2 + 3. AI check the new URLs, then read the ones it kept. Repeats for links found one level deeper.
    for (let round = 0; round < MAX_ROUNDS && !signal.aborted; round++) {
      const toCheck = [...depth.keys()].filter((u) => !aiChecked.has(u))
      if (!toCheck.length) break
      toCheck.forEach((u) => aiChecked.add(u))
      const prompt = fillTemplate(s.aiCheck.prompt, { ...vars, URLS: toCheck.join('\n') })
      const career = await askForUrls(`AI check: ${toCheck.length} URLs`, company, s.aiCheck, prompt, toCheck, signal)
      if (signal.aborted) break
      if (!career) {
        for (const u of toCheck) checked.set(u, { status: 'failed', note: 'AI check failed' })
        break
      }
      for (const u of toCheck) if (!career.has(u)) checked.set(u, { status: 'not career page' })
      const todo = toCheck.filter((u) => career.has(u))
      logStore.add('ai-match', `AI check: ${todo.length}/${toCheck.length} URLs lead to career pages — ${company.name}`, todo.join('\n') || 'None')
      if (!todo.length) break
      logStore.add('search', `Reading ${todo.length} pages (GET, ${concurrency} at a time) — ${company.name}`)
      await pool(todo, concurrency, signal, readPage)
      if (!(await checkpoint())) break
    }
    if (signal.aborted) break

    // 4. AI decides which pages to keep, KEEP_BATCH pages per call.
    for (let b = 0; b < pages.length && !signal.aborted; b += KEEP_BATCH) {
      if (!(await checkpoint())) break
      const batch = pages.slice(b, b + KEEP_BATCH)
      const block = batch
        .map(
          (p, n) =>
            `[${n + 1}] URL: ${p.url}\nTitle: ${p.title || '(none)'}${p.jobData ? `\nJob data: ${p.jobData}` : ''}\nText: ${snippetOf(p.text, titleAt, PAGE_TEXT_CHARS) || '(empty)'}`
        )
        .join('\n\n')
      const prompt = fillTemplate(s.aiKeep.prompt, { ...vars, PAGES: block })
      const urls = batch.map((p) => p.url)
      const kept = await askForUrls(`decide whether to keep ${batch.length} pages`, company, s.aiKeep, prompt, urls, signal)
      if (signal.aborted) break
      for (const p of batch) {
        if (!kept) checked.set(p.url, { status: 'failed', note: 'AI decision failed' })
        else if (kept.has(p.url)) checked.set(p.url, { status: 'kept', candidate: { url: p.url, pageTitle: p.title, snippet: snippetOf(p.text, titleAt, SNIPPET_CHARS) } })
        else checked.set(p.url, { status: 'not kept by AI' })
      }
    }
    if (signal.aborted) break

    const candidates = [...checked.values()].flatMap((r) => (r.status === 'kept' ? [r.candidate] : []))
    for (const c of candidates) logStore.add('link', `Potential job advert: ${c.pageTitle || c.url}`, c.url)
    const counts = new Map<string, number>()
    for (const r of checked.values()) counts.set(r.status, (counts.get(r.status) ?? 0) + 1)
    logStore.add(
      'data',
      `URLs checked: ${checked.size} — ${company.name}`,
      [...counts].map(([st, n]) => `${st}: ${n}`).join(', ') +
        '\n\n' +
        [...checked].map(([u, r]) => `[${r.status}] ${u}${'note' in r && r.note ? ` (${r.note})` : ''}`).join('\n')
    )
    task.end('done', { details: `${careersUrl || company.domain}\n${pages.length} pages read, ${candidates.length} potential job adverts` })
    results.push({ company, candidates })
  }
  return results
}
