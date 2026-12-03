// Step 3 "Run web search query": for each company, runs the Google search query in the Browser tab
// and collects the result links (first results page). Captcha / consent pages ask the user to act in the Browser tab.
import { browserController } from '../../browser/browserController'
import { logStore } from '../../logs/logStore'
import { workflowSettings } from '../workflowSettings'
import type { EntryLists } from './entryData'
import type { Company } from './jobSources'
import { buildSearchQuery } from './searchQuery'

export interface SearchResult {
  company: Company
  query: string
  links: string[]
}

/** Random pause between searches so Google is less likely to show a captcha. */
const DELAY_MIN_MS = 3_000
const DELAY_MAX_MS = 7_000

// Runs inside the Google results page: organic result links (the ones with a title), de-duplicated.
const EXTRACT_LINKS_JS = `(() => {
  const out = []
  for (const a of document.querySelectorAll('#search a[href]')) {
    if (!a.querySelector('h3')) continue
    let href = a.href
    try {
      const u = new URL(href)
      if (u.hostname.endsWith('google.com') && u.pathname === '/url') href = u.searchParams.get('q') || u.searchParams.get('url') || href
    } catch {}
    if (/^https?:/.test(href) && !/^https?:\\/\\/([^/]*\\.)?google\\./.test(href) && !out.includes(href)) out.push(href)
  }
  return out
})()`

const BLOCKED_JS = `!!(location.pathname.startsWith('/sorry') || location.hostname.startsWith('consent.') ||
  document.querySelector('form#captcha-form, iframe[src*="recaptcha"]'))`

const RESULTS_READY_JS = `!!document.querySelector('#search') || !!document.querySelector('#botstuff, #topstuff')`

const isBlocked = (): Promise<boolean> => browserController.run<boolean>(BLOCKED_JS)

/** Returns the results so far (empty list if nothing ran). Stops early if `signal` is aborted. */
export async function runWebSearch(
  companies: Company[],
  lists: EntryLists,
  signal: AbortSignal,
  checkpoint: () => Promise<boolean>
): Promise<SearchResult[]> {
  const template = await workflowSettings.loadText('searchQuery')
  const results: SearchResult[] = []

  for (const [i, company] of companies.entries()) {
    if (!(await checkpoint())) break
    if (i > 0) await browserController.sleep(DELAY_MIN_MS + Math.random() * (DELAY_MAX_MS - DELAY_MIN_MS), signal)
    if (signal.aborted) break

    const query = buildSearchQuery(template, lists, company)
    const task = logStore.task('search', `Google search ${i + 1}/${companies.length}: ${company.name}`, query)

    try {
      await browserController.navigate(`https://www.google.com/search?q=${encodeURIComponent(query)}&hl=en`)

      if (await isBlocked()) {
        const wait = logStore.task('action-required', 'Google needs you: solve the captcha / accept the page in the Browser tab', await browserController.url())
        const ok = await browserController.waitForUser(
          'Google is asking for a check. Complete it here — the search continues automatically.',
          async () => !(await isBlocked()) && (await browserController.run<boolean>(RESULTS_READY_JS)),
          signal
        )
        if (!ok) break
        wait.end('done')
        logStore.add('system', 'Google check done, search continues')
      }

      const links = await browserController.run<string[]>(EXTRACT_LINKS_JS)
      task.end('done')
      results.push({ company, query, links })
      logStore.add('data', `${links.length} links found: ${company.name}`, links.length ? links.join('\n') : 'No results')
    } catch (err) {
      if (signal.aborted) break
      task.end('failed')
      logStore.add('error', `Google search failed: ${company.name}`, err instanceof Error ? err.message : String(err))
    }
  }

  return results
}
