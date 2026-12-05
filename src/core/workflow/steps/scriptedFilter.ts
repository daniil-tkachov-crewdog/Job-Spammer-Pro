// Scripted branch, step 3 "Filter out potential job adverts" (plain code, no AI).
// Company's own domain only (and its subdomains). For each company:
// 1. Collect URLs: job-looking URLs from the sitemap(s), every link on the careers page (Browser tab if the page is
//    built by JavaScript), and links one level deeper from job-looking pages. Junk URLs (terms, privacy, files…) dropped.
// 2. GET each URL (6 at a time) and keep pages that mention the job title + the location + an advert word,
//    or that hold Google's JobPosting data with a matching title and location.
// Every step is logged; every page read is listed with its result.
import { browserController } from '../../browser/browserController'
import { logStore } from '../../logs/logStore'
import type { EntryValues } from './entryData'
import type { Company } from './jobSources'
import { collectLinks, settle } from './webSearch'

export interface Candidate {
  url: string
  /** Page <title> or JobPosting title. */
  pageTitle: string
  /** Short text around the job title, for the AI check. */
  snippet: string
  /** How the page was matched. */
  via: 'job-data' | 'text'
}

export interface FilterResult {
  company: Company
  candidates: Candidate[]
}

const MAX_URLS = 300
const CONCURRENCY = 6
const GET_TIMEOUT_MS = 15_000
const MAX_SITEMAPS = 10
/** Pages whose GET text is (almost) empty are read in the Browser tab instead, up to this many per company. */
const MAX_BROWSER_PAGES = 20
const EMPTY_TEXT_CHARS = 300
const SNIPPET_CHARS = 800

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

const JOB_URL_RE = /(job|career|vacanc|position|opening|role|recruit|hiring|opportunit)/i
const JUNK_URL_RE =
  /(terms|privacy|cookie|legal|polic|accessibility|sitemap|login|log-in|signin|sign-in|register|signup|sign-up|blog|news|press|investor|modern-slavery|contact|about-us)/i
const FILE_RE = /\.(pdf|docx?|xlsx?|pptx?|zip|jpe?g|png|gif|svg|webp|ico|mp4|mp3|css|js|json|xml|rss|txt)$/i
const ADVERT_RE =
  /\b(apply|application|responsibilities|requirements|salary|closing date|job description|about the role|what you('|’)?ll do|key duties)\b/i
const STOP_WORDS = new Set(['and', 'or', 'of', 'the', 'a', 'an', 'to', 'for', 'in', 'at', '&', '-', '/'])

type PageResult =
  | { status: 'kept'; candidate: Candidate }
  | { status: 'no title' | 'no location' | 'no advert words' | 'not html' | 'failed'; note?: string }

// ---------- helpers ----------

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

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

async function get(url: string, signal: AbortSignal): Promise<{ html: string; type: string }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.any([signal, AbortSignal.timeout(GET_TIMEOUT_MS)])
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

function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()
}

function pageTitleOf(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : ''
}

function hrefsOf(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi)].map((m) => decodeEntities(m[1]))
}

/** Google's job data (schema.org JobPosting) from the page, if any. */
function jobPostingOf(html: string): { title: string; location: string } | null {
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

/** Every meaningful word of the job title must appear (any case, any order). Empty = no check. */
function titleMatcher(jobTitle: string): (text: string) => number {
  const words = jobTitle
    .toLowerCase()
    .split(/[\s,/&()-]+/)
    .filter((w) => w && !STOP_WORDS.has(w))
  if (!words.length) return () => 0
  const res = words.map((w) => new RegExp(`\\b${escapeRe(w)}`, 'i'))
  const first = new RegExp(`\\b${escapeRe(words[0])}`, 'i')
  // Returns the index of the first title word, or -1 if not every word is present.
  return (text) => (res.every((r) => r.test(text)) ? Math.max(0, text.search(first)) : -1)
}

/** First part of the location ("London" from "London, UK"). Empty = no check. */
function locationMatcher(location: string): (text: string) => boolean {
  const main = location.split(',')[0].trim()
  if (!main) return () => true
  const re = new RegExp(`\\b${escapeRe(main)}\\b`, 'i')
  return (text) => re.test(text)
}

const used = (v: string | undefined): string => (v && v !== 'any' ? v : '')

/** Runs `fn` over `items`, `limit` at a time. Stops starting new items once `signal` is aborted. */
async function pool<T>(items: T[], limit: number, signal: AbortSignal, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length && !signal.aborted) await fn(items[next++])
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}

// ---------- URL collection ----------

/** Job-looking page URLs from robots.txt sitemaps and /sitemap.xml (sitemap index files are followed). */
async function sitemapUrls(company: Company, careersUrl: string, signal: AbortSignal): Promise<string[]> {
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
      const { html } = await get(`${root}/robots.txt`, signal)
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
      xml = (await get(sm, signal)).html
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
async function careersPageLinks(company: Company, careersUrl: string, signal: AbortSignal): Promise<string[]> {
  const fromLinks = (raw: string[], base: string): string[] => [
    ...new Set(raw.map((h) => cleanUrl(h, base, company.domain)).filter((u): u is string => !!u))
  ]

  let links: string[] = []
  try {
    const { html } = await get(careersUrl, signal)
    links = fromLinks(hrefsOf(html), careersUrl)
    logStore.add('search', `Careers page read (GET): ${links.length} links — ${company.name}`, `${careersUrl}\n\n${links.join('\n') || 'No links'}`)
  } catch (err) {
    logStore.add('error', `Careers page GET failed: ${company.name}`, `${careersUrl}\n${err instanceof Error ? err.message : String(err)}`)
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
    task.end('failed', { details: `${careersUrl}\n${err instanceof Error ? err.message : String(err)}` })
  }
  return links
}

// ---------- page check ----------

async function browserText(url: string, signal: AbortSignal): Promise<string> {
  await browserController.navigate(url)
  await settle(signal)
  return browserController.run<string>(`document.body ? document.body.innerText : ''`)
}

// ---------- main ----------

export async function filterJobAdverts(
  companies: Company[],
  values: EntryValues,
  signal: AbortSignal,
  checkpoint: () => Promise<boolean>
): Promise<FilterResult[]> {
  const jobTitle = used(values.JOB_TITLE)
  const location = used(values.LOCATION)
  const titleAt = titleMatcher(jobTitle)
  const inLocation = locationMatcher(location)
  logStore.add(
    'system',
    'Filter rules',
    `Job title words: ${jobTitle || '(not used)'}\nLocation: ${location ? location.split(',')[0].trim() : '(not used)'}\n` +
      `Advert words: apply, responsibilities, requirements, salary, closing date, job description…\nCompany's own domain only, max ${MAX_URLS} pages per company`
  )

  const results: FilterResult[] = []
  for (const [i, company] of companies.entries()) {
    if (!(await checkpoint())) break
    const label = `${i + 1}/${companies.length}: ${company.name}`
    const careersUrl = company.careersUrl ? (/^https?:\/\//i.test(company.careersUrl) ? company.careersUrl : `https://${company.careersUrl}`) : ''
    const task = logStore.task('search', `Filter ${label}`, careersUrl || company.domain)

    // 1. Collect URLs.
    const depth = new Map<string, number>()
    const add = (urls: string[], d: number): void => {
      for (const u of urls) if (!depth.has(u) && depth.size < MAX_URLS) depth.set(u, d)
    }
    if (careersUrl) add(await careersPageLinks(company, careersUrl, signal), 1)
    else logStore.add('error', `No careers page: ${company.name}`, 'Only the sitemap is used')
    if (signal.aborted) break
    add(await sitemapUrls(company, careersUrl, signal), 2)
    if (signal.aborted) break
    logStore.add('data', `${depth.size} URLs to check — ${company.name}`, [...depth.keys()].join('\n') || 'None')

    // 2. GET each page; follow links one level deeper from job-looking level-1 pages.
    const checked = new Map<string, PageResult>()
    let browserPages = 0
    const checkPage = async (url: string): Promise<void> => {
      let html = ''
      let text = ''
      try {
        const res = await get(url, signal)
        if (!/html|xml/i.test(res.type) && res.type) {
          checked.set(url, { status: 'not html', note: res.type })
          return
        }
        html = res.html
        text = htmlToText(html)
      } catch (err) {
        if (signal.aborted) return
        checked.set(url, { status: 'failed', note: err instanceof Error ? err.message : String(err) })
        return
      }

      // Level-1 job-looking pages (e.g. a vacancies list): queue their links as level 2.
      if (depth.get(url) === 1 && JOB_URL_RE.test(new URL(url).pathname)) {
        const before = depth.size
        add(hrefsOf(html).map((h) => cleanUrl(h, url, company.domain)).filter((u): u is string => !!u), 2)
        if (depth.size > before) logStore.add('link', `+${depth.size - before} links one level deeper — ${company.name}`, url)
      }

      // Google job data: trust its title + location.
      const jp = jobPostingOf(html)
      if (jp) {
        const titleOk = titleAt(jp.title) >= 0 || (!jobTitle)
        const locOk = inLocation(jp.location) || inLocation(text)
        if (titleOk && locOk) {
          checked.set(url, { status: 'kept', candidate: { url, pageTitle: jp.title || pageTitleOf(html), snippet: snippetOf(text, titleAt), via: 'job-data' } })
        } else checked.set(url, { status: titleOk ? 'no location' : 'no title', note: `job data: ${jp.title}` })
        return
      }

      // Empty text from GET on a job-looking URL: read it in the Browser tab (one at a time, capped).
      if (text.length < EMPTY_TEXT_CHARS && JOB_URL_RE.test(new URL(url).pathname) && browserPages < MAX_BROWSER_PAGES) {
        browserPages++
        const t = logStore.task('search', `Page read in Browser tab (JavaScript page) — ${company.name}`, url)
        try {
          text = (await browserQueue(() => browserText(url, signal))).replace(/\s+/g, ' ').trim()
          t.end('done', { details: `${url}\n${text.length} characters` })
        } catch (err) {
          t.end('failed', { details: `${url}\n${err instanceof Error ? err.message : String(err)}` })
        }
      }

      const at = titleAt(text)
      if (jobTitle && at < 0) checked.set(url, { status: 'no title' })
      else if (!inLocation(text)) checked.set(url, { status: 'no location' })
      else if (!ADVERT_RE.test(text)) checked.set(url, { status: 'no advert words' })
      else checked.set(url, { status: 'kept', candidate: { url, pageTitle: pageTitleOf(html), snippet: snippetOf(text, titleAt), via: 'text' } })
    }

    // Level 1 first (may add level-2 links), then everything not yet checked.
    for (let round = 0; round < 3 && !signal.aborted; round++) {
      const todo = [...depth.keys()].filter((u) => !checked.has(u))
      if (!todo.length) break
      logStore.add('search', `Reading ${todo.length} pages (GET, ${CONCURRENCY} at a time) — ${company.name}`)
      await pool(todo, CONCURRENCY, signal, checkPage)
      if (!(await checkpoint())) break
    }
    if (signal.aborted) break

    const candidates = [...checked.values()].flatMap((r) => (r.status === 'kept' ? [r.candidate] : []))
    for (const c of candidates) logStore.add('link', `Potential job advert (${c.via === 'job-data' ? 'job data' : 'text match'}): ${c.pageTitle || c.url}`, c.url)
    const counts = new Map<string, number>()
    for (const r of checked.values()) counts.set(r.status, (counts.get(r.status) ?? 0) + 1)
    logStore.add(
      'data',
      `Pages read: ${checked.size} — ${company.name}`,
      [...counts].map(([s, n]) => `${s}: ${n}`).join(', ') +
        '\n\n' +
        [...checked].map(([u, r]) => `[${r.status}] ${u}${'note' in r && r.note ? ` (${r.note})` : ''}`).join('\n')
    )
    task.end('done', { details: `${careersUrl || company.domain}\n${checked.size} pages read, ${candidates.length} potential job adverts` })
    results.push({ company, candidates })
  }
  return results
}

function snippetOf(text: string, titleAt: (t: string) => number): string {
  const at = Math.max(0, titleAt(text))
  const start = Math.max(0, at - 200)
  return text.slice(start, start + SNIPPET_CHARS)
}

/** The Browser tab can show one page at a time: browser reads run one after another. */
let browserChain: Promise<unknown> = Promise.resolve()
function browserQueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = browserChain.then(fn, fn)
  browserChain = run.catch(() => undefined)
  return run
}
