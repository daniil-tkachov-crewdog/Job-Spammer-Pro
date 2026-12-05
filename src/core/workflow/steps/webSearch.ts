// Step 3 "Run web search query" (careers-page version):
// for each company, opens its careers page in the Browser tab, waits until the page is fully built, collects every link
// (link text + URL), follows "Next" / "Load more" up to 25 pages, removes junk links, then asks the AI which links
// are single job adverts matching the search. (The Google search query is not used for now.)
import { aiClient } from '../../ai/aiClient'
import { browserController } from '../../browser/browserController'
import { logStore } from '../../logs/logStore'
import { workflowSettings } from '../workflowSettings'
import { fillTemplate, type EntryValues } from './entryData'
import type { Company } from './jobSources'

export interface SearchResult {
  company: Company
  /** Job advert URLs the AI picked. */
  links: string[]
}

interface PageLink {
  url: string
  text: string
}

const MAX_PAGES = 25
/** Page load can take as long as it needs, up to this. */
const LOAD_TIMEOUT_MS = 120_000
/** After load, wait until the link count stops changing (JS-built job lists), up to this. */
const SETTLE_MAX_MS = 60_000
const SETTLE_POLL_MS = 500
const SETTLE_STABLE_POLLS = 4
/** Safety cap on links sent to the AI in one prompt. */
const MAX_LINKS_FOR_AI = 2_000

// Runs in the page: every link as { url, text }, junk removed, de-duplicated (longest text kept).
const COLLECT_LINKS_JS = `(() => {
  const JUNK_HOST = /(^|\\.)(facebook|twitter|x|instagram|linkedin|youtube|tiktok|pinterest|glassdoor|threads|whatsapp)\\.com$/i
  const JUNK_PATH = /(privacy|cookie|terms|legal|accessibility|sitemap|modern-slavery|login|log-in|signin|sign-in|register|signup|sign-up)/i
  const out = new Map()
  for (const a of document.querySelectorAll('a[href]')) {
    let u
    try { u = new URL(a.href, location.href) } catch { continue }
    if (!/^https?:$/.test(u.protocol) || JUNK_HOST.test(u.hostname) || JUNK_PATH.test(u.pathname)) continue
    u.hash = ''
    const url = u.href
    if (url === location.href.split('#')[0]) continue
    const text = (a.innerText || a.textContent || a.getAttribute('aria-label') || a.title || '').replace(/\\s+/g, ' ').trim().slice(0, 150)
    const prev = out.get(url)
    if (prev === undefined || text.length > prev.length) out.set(url, text)
  }
  return [...out].map(([url, text]) => ({ url, text }))
})()`

const LINK_COUNT_JS = `document.readyState + ':' + document.querySelectorAll('a[href]').length`

// Runs in the page: clicks a "Next page" / "Load more" control if one exists. Returns true if clicked.
const CLICK_NEXT_JS = `(() => {
  const RE = /^(next|next page|next ›|next »|›|»|>|load more|load more jobs|show more|show more jobs|more jobs|view more|view more jobs|see more|see more jobs)$/i
  const off = (el) => el.disabled || el.getAttribute('aria-disabled') === 'true' || /\\bdisabled\\b/i.test(el.className || '')
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  const els = [...document.querySelectorAll('a, button, [role="button"]')]
  const label = (el) => (el.innerText || el.textContent || el.getAttribute('aria-label') || el.title || '').replace(/\\s+/g, ' ').trim()
  const el =
    els.find((e) => e.getAttribute('rel') === 'next' && !off(e) && visible(e)) ||
    els.find((e) => RE.test(label(e)) && !off(e) && visible(e)) ||
    els.find((e) => /^next( page)?$/i.test(e.getAttribute('aria-label') || '') && !off(e) && visible(e))
  if (!el) return false
  el.scrollIntoView({ block: 'center' })
  el.click()
  return true
})()`

/** Waits until the page has loaded and its link count stopped changing. Survives in-page navigations. */
export async function settle(signal: AbortSignal): Promise<void> {
  const end = Date.now() + SETTLE_MAX_MS
  let last = ''
  let stable = 0
  while (Date.now() < end && !signal.aborted) {
    await browserController.sleep(SETTLE_POLL_MS, signal)
    const now = await browserController.run<string>(LINK_COUNT_JS).catch(() => '')
    if (now && now === last && now.startsWith('complete')) {
      if (++stable >= SETTLE_STABLE_POLLS) return
    } else {
      stable = 0
      last = now
    }
  }
}

/** Opens the careers page and collects links from up to MAX_PAGES pages. */
export async function collectLinks(startUrl: string, signal: AbortSignal): Promise<{ links: PageLink[]; pages: number }> {
  const all = new Map<string, string>()
  const addAll = (links: PageLink[]): number => {
    let added = 0
    for (const l of links) {
      const prev = all.get(l.url)
      if (prev === undefined) added++
      if (prev === undefined || l.text.length > prev.length) all.set(l.url, l.text)
    }
    return added
  }

  await browserController.navigate(startUrl, LOAD_TIMEOUT_MS)
  await settle(signal)
  addAll(await browserController.run<PageLink[]>(COLLECT_LINKS_JS))

  let pages = 1
  while (pages < MAX_PAGES && !signal.aborted) {
    const clicked = await browserController.run<boolean>(CLICK_NEXT_JS).catch(() => false)
    if (!clicked) break
    await settle(signal)
    const added = addAll(await browserController.run<PageLink[]>(COLLECT_LINKS_JS).catch(() => []))
    if (added === 0) break // nothing new: last page reached
    pages++
  }

  return { links: [...all].map(([url, text]) => ({ url, text })), pages }
}

function parseUrls(output: string): string[] {
  const start = output.indexOf('[')
  const end = output.lastIndexOf(']')
  const data = JSON.parse(start >= 0 && end > start ? output.slice(start, end + 1) : output) as unknown
  if (!Array.isArray(data)) throw new Error('AI answer is not a JSON list')
  return [...new Set(data.filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u.trim())).map((u) => u.trim()))]
}

function careersUrlOf(c: Company): string {
  if (/^https?:\/\//i.test(c.careersUrl)) return c.careersUrl
  if (c.careersUrl) return `https://${c.careersUrl.replace(/^\/+/, '')}`
  return ''
}

/** Returns the results so far. Stops early if `signal` is aborted. */
export async function runWebSearch(
  companies: Company[],
  values: EntryValues,
  signal: AbortSignal,
  checkpoint: () => Promise<boolean>
): Promise<SearchResult[]> {
  const template = await workflowSettings.loadText('jobLinksPrompt')
  const results: SearchResult[] = []

  for (const [i, company] of companies.entries()) {
    if (!(await checkpoint())) break
    const label = `${i + 1}/${companies.length}: ${company.name}`
    const startUrl = careersUrlOf(company)
    if (!startUrl) {
      logStore.add('error', `No careers page: ${company.name}`, 'The AI gave no careers URL for this company — skipped')
      continue
    }

    // 1. Open the careers page(s) and collect links.
    const browse = logStore.task('search', `Careers page ${label}`, startUrl)
    let links: PageLink[]
    try {
      const res = await collectLinks(startUrl, signal)
      if (signal.aborted) break
      links = res.links
      browse.end('done', { details: `${startUrl}\n${res.pages} page${res.pages === 1 ? '' : 's'} read` })
    } catch (err) {
      if (signal.aborted) break
      browse.end('failed')
      logStore.add('error', `Could not read careers page: ${company.name}`, err instanceof Error ? err.message : String(err))
      continue
    }

    const lines = links.slice(0, MAX_LINKS_FOR_AI).map((l) => `${l.text || '(no text)'} → ${l.url}`)
    logStore.add(
      'data',
      `${links.length} links collected: ${company.name}`,
      (links.length > MAX_LINKS_FOR_AI ? `Only the first ${MAX_LINKS_FOR_AI} are sent to the AI\n` : '') + (lines.join('\n') || 'No links')
    )
    if (!links.length) continue
    if (!(await checkpoint())) break

    // 2. Ask the AI which links are matching job adverts.
    const prompt = fillTemplate(template, { ...values, COMPANY_NAME: company.name, COMPANY_DOMAIN: company.domain, LINKS: lines.join('\n') })
    const ai = logStore.task('ai', `AI task: pick job adverts — ${company.name}`, prompt)
    try {
      const res = await aiClient.ask(prompt, signal)
      ai.end('done')
      logStore.add('ai', `AI output (${res.model}${res.webSearch ? ', web search on' : ''}): ${company.name}`, res.output)
      const picked = parseUrls(res.output)
      results.push({ company, links: picked })
      logStore.add('data', `${picked.length} job adverts selected: ${company.name}`, picked.join('\n') || 'None matched')
    } catch (err) {
      if (signal.aborted) break
      ai.end('failed')
      logStore.add('error', `AI task failed: pick job adverts — ${company.name}`, err instanceof Error ? err.message : String(err))
    }
  }

  return results
}
