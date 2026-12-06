// Job Search stage, "Database Search" branch (Dashboard → Job Search Process = Database Search). Runs after step 1
// "Get the entry data". No AI is used in this stage:
// 2 "Get the Database data" — the stored links of every non-frozen Database entry of the Dashboard "Where to look" type.
// 3 "Filter out unsuitable jobs" — GETs each link and keeps it only if the page matches the Dashboard criteria
//   (job title, location, seniority, job type), judged by script from its job data, title and text.
// 4 "Verify the job is live" — opens each kept page in the Browser tab; kept only if it loads with no error.
// The live job adverts are saved and handed to CV Generation + Application. Every action is logged.
import { browserController } from '../../browser/browserController'
import { logStore } from '../../logs/logStore'
import { jobStore, type JobAdvert } from '../../jobs/jobStore'
import { sourceDb } from '../../database/sourceDb'
import { JOB_SOURCE_OPTIONS, jobSourceWords } from '../../../shared/options'
import type { DbEntry, JobSource } from '../../../shared/types'
import type { EntryLists } from './entryData'
import { FILE_RE, JUNK_URL_RE, htmlToText, jobPostingOf, pageTitleOf, pool, titleMatcher } from './scriptedFilter'

const GET_TIMEOUT_MS = 20_000
const GET_CONCURRENCY = 6
const VERIFY_TIMEOUT_MS = 45_000
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

/** Words that mark each seniority level in a job title. */
const SENIORITY_WORDS: Record<string, RegExp> = {
  'Trainee program': /\b(trainee|intern(ship)?|apprentice|graduate)\b/i,
  'Entry level': /\b(entry[- ]level|graduate|trainee)\b/i,
  Junior: /\b(junior|jr\.?)\b/i,
  Mid: /\b(mid[- ]?level|intermediate)\b/i,
  Senior: /\b(senior|sr\.?)\b/i,
  Lead: /\b(lead|principal|head of|manager)\b/i
}

/** Words that mark each job type in the page text, in two groups: contract kind and work place. */
const JOB_TYPE_GROUPS: Record<string, RegExp>[] = [
  {
    'Full-time': /\bfull[- ]?time\b|\bpermanent\b/i,
    'Part-time': /\bpart[- ]?time\b/i,
    Contract: /\bcontract(or)?\b|\bfixed[- ]term\b|\btemporary\b/i
  },
  {
    Remote: /\bremote\b|\bwork from home\b|\bwfh\b/i,
    'On-site': /\bon[- ]?site\b|\bin[- ]office\b/i,
    Hybrid: /\bhybrid\b/i
  }
]

interface Link {
  url: string
  entry: DbEntry
}

interface PageInfo {
  url: string
  entry: DbEntry
  title: string
  location: string
}

type Verdict = { keep: true; page: PageInfo } | { keep: false; reason: string }

const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err))

/** Location words of "London, UK" → ["london"]: the first part is enough (the country is often missing). */
const locationWords = (loc: string): string[] => {
  const first = loc.split(/[,(]/)[0].trim().toLowerCase()
  return first ? [first] : []
}

async function readPage(url: string, signal: AbortSignal): Promise<{ html: string; type: string }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.any([signal, AbortSignal.timeout(GET_TIMEOUT_MS)])
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return { html: await res.text(), type: res.headers.get('content-type') ?? '' }
}

/** Script-only check of one page against the Dashboard criteria. */
function judge(link: Link, html: string, lists: EntryLists): Verdict {
  const posting = jobPostingOf(html)
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]
  const title = (posting?.title || (h1 ? htmlToText(h1) : '') || pageTitleOf(html)).trim()
  const heading = [posting?.title, h1 ? htmlToText(h1) : '', pageTitleOf(html)].filter(Boolean).join(' | ')
  const text = htmlToText(html)

  // Job title: every meaningful word of the Dashboard job title in the job title / heading / page title.
  const wanted = lists.JOB_TITLE[0]
  if (wanted && titleMatcher(wanted)(heading) < 0) return { keep: false, reason: `title does not match "${wanted}"` }

  // Location: in the job data location, or anywhere on the page.
  const loc = lists.LOCATION[0]
  if (loc) {
    const words = locationWords(loc)
    const where = `${posting?.location ?? ''} ${text}`.toLowerCase()
    if (words.length && !words.some((w) => where.includes(w))) return { keep: false, reason: `location "${loc}" not found` }
  }

  // Seniority: rejected only if the title names a level that was not chosen.
  if (lists.SENIORITY.length) {
    const named = Object.entries(SENIORITY_WORDS).filter(([, re]) => re.test(heading)).map(([label]) => label)
    if (named.length && !named.some((n) => lists.SENIORITY.includes(n))) return { keep: false, reason: `seniority is ${named.join(' / ')}` }
  }

  // Job type, per group (contract kind / work place): rejected only if the page names types of a group the user chose
  // from, and none of the chosen ones.
  for (const group of JOB_TYPE_GROUPS) {
    const chosen = lists.JOB_TYPE.filter((t) => t in group)
    if (!chosen.length) continue
    const named = Object.entries(group).filter(([, re]) => re.test(text)).map(([label]) => label)
    if (named.length && !named.some((n) => chosen.includes(n))) return { keep: false, reason: `job type is ${named.join(' / ')}` }
  }

  return { keep: true, page: { url: link.url, entry: link.entry, title, location: loc ?? '' } }
}

/** Returns the live job adverts, or null if the branch failed or was stopped. */
export async function runDatabaseSearch(
  lists: EntryLists,
  signal: AbortSignal,
  checkpoint: () => Promise<boolean>,
  source: JobSource
): Promise<JobAdvert[] | null> {
  const w = jobSourceWords(source)
  const sourceLabel = JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label ?? source

  // ---- Step 2: Get the Database data ----
  if (!(await checkpoint())) return null
  const step2 = logStore.task('system', 'Step 2: Get the Database data', `Where to look: ${sourceLabel}`)
  const { entries } = await sourceDb.state()
  const ofType = entries.filter((e) => e.type === source)
  const frozen = ofType.filter((e) => e.frozen)
  const active = ofType.filter((e) => !e.frozen)
  if (frozen.length) logStore.add('data', `Database: ${frozen.length} frozen ${w.many} skipped`, frozen.map((e) => e.name).join('\n'))
  const seen = new Set<string>()
  const links: Link[] = []
  let junk = 0
  for (const entry of active) {
    for (const url of entry.jobs) {
      if (seen.has(url)) continue
      seen.add(url)
      try {
        const path = new URL(url).pathname
        if (JUNK_URL_RE.test(path) || FILE_RE.test(path)) {
          junk++
          continue
        }
      } catch {
        junk++
        continue
      }
      links.push({ url, entry })
    }
  }
  logStore.add(
    'data',
    `Database data: ${links.length} links from ${active.length} ${w.many}`,
    active.map((e) => `${e.name} — ${e.careersUrl} — ${e.jobs.length} links${e.lastSyncedAt ? '' : ' (never synced)'}`).join('\n') ||
      `No active ${w.many} of type "${sourceLabel}" in the Database`
  )
  if (junk) logStore.add('data', `Database: ${junk} non-job links dropped (terms, privacy, files…)`)
  if (!active.length) {
    step2.end('failed', { details: `No active ${w.many} in the Database` })
    logStore.add('error', `Workflow ended: the Database has no active ${w.many} (${sourceLabel})`)
    return null
  }
  step2.end('done', { details: `${links.length} links from ${active.length} ${w.many}` })

  // ---- Step 3: Filter out unsuitable jobs (script only) ----
  if (!(await checkpoint())) return null
  const criteria = [
    lists.JOB_TITLE.length ? `Job title: ${lists.JOB_TITLE.join(', ')}` : '',
    lists.LOCATION.length ? `Location: ${lists.LOCATION.join(', ')}` : '',
    lists.SENIORITY.length ? `Seniority: ${lists.SENIORITY.join(', ')}` : '',
    lists.JOB_TYPE.length ? `Job type: ${lists.JOB_TYPE.join(', ')}` : ''
  ].filter(Boolean)
  const step3 = logStore.task('system', 'Step 3: Filter out unsuitable jobs', `${links.length} pages — script only, no AI\n${criteria.join('\n') || 'No criteria'}`)
  const kept: PageInfo[] = []
  const rejected: string[] = []
  await pool(links, GET_CONCURRENCY, signal, async (link) => {
    if (!(await checkpoint())) return
    try {
      const { html, type } = await readPage(link.url, signal)
      if (type && !/html/i.test(type)) {
        rejected.push(`${link.url} — not a web page (${type})`)
        return
      }
      const v = judge(link, html, lists)
      if (v.keep) {
        kept.push(v.page)
        logStore.add('data', `Kept: ${v.page.title || link.url} — ${link.entry.name}`, link.url)
      } else rejected.push(`${link.url} — ${v.reason}`)
    } catch (err) {
      if (!signal.aborted) rejected.push(`${link.url} — could not read (${errText(err)})`)
    }
  })
  if (signal.aborted) return null
  logStore.add('data', `Filter: ${rejected.length} pages dropped`, rejected.join('\n') || 'None')
  step3.end('done', { details: `${kept.length} of ${links.length} pages match the criteria` })

  // ---- Step 4: Verify the job is live ----
  if (!(await checkpoint())) return null
  const step4 = logStore.task('system', 'Step 4: Verify the job is live', `${kept.length} pages — watch them in the Browser tab`)
  const live: PageInfo[] = []
  for (const page of kept) {
    if (!(await checkpoint())) return null
    try {
      const code = await browserController.navigateWithStatus(page.url, VERIFY_TIMEOUT_MS)
      if (code >= 400) {
        logStore.add('data', `Not live (HTTP ${code}): ${page.title || page.url}`, page.url)
        continue
      }
      live.push(page)
      logStore.add('data', `Live: ${page.title || page.url} — ${page.entry.name}`, page.url)
    } catch (err) {
      if (signal.aborted) return null
      logStore.add('data', `Not live (${errText(err)}): ${page.title || page.url}`, page.url)
    }
  }
  step4.end('done', { details: `${live.length} of ${kept.length} job adverts are live` })

  const jobs: JobAdvert[] = live.map((p) => ({ url: p.url, company: p.entry.name, title: p.title, location: p.location }))
  const added = await jobStore.save(jobs)
  logStore.add(
    'data',
    `Database search done: ${jobs.length} job adverts saved (${added} new)`,
    jobs.map((j) => `${j.company} — ${j.title}\n${j.url}`).join('\n\n') || 'No job adverts found'
  )
  return jobs
}
