// Gets every link on a career page and up to 3 levels deeper: each page is read with a plain GET of the HTML first;
// if that fails or finds (almost) nothing because the page is built by JavaScript, it is loaded in a hidden browser
// window and the rendered links are read. Pages are followed only on the career page's host, the company domain
// and other hosts the career page links to with a job-looking path (e.g. the company's job system); junk pages (terms, privacy…) are not
// followed. All links are returned once (duplicates removed).
import { BrowserWindow, session } from 'electron'

const FETCH_TIMEOUT_MS = 20_000
const BROWSER_TIMEOUT_MS = 20_000
const RENDER_WAIT_MS = 2_000
/** Fewer links than this from the plain HTML = probably a JavaScript page, so the browser is used. */
const MIN_LINKS = 3
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const ASSET_RE = /\.(pdf|png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf|eot|zip|mp4|mp3)(\?|$)/i

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/').replace(/&#47;/g, '/').replace(/&quot;/g, '"').replace(/&#39;/g, "'")

/** Absolute http(s) links, without #fragments, assets or the page itself; no duplicates. */
function cleanLinks(hrefs: string[], base: string): string[] {
  const page = new URL(base)
  page.hash = ''
  const out = new Set<string>()
  for (const h of hrefs) {
    try {
      const u = new URL(decode(h.trim()), base)
      if (!/^https?:$/.test(u.protocol)) continue
      u.hash = ''
      const s = u.toString()
      if (s === page.toString() || ASSET_RE.test(u.pathname)) continue
      out.add(s)
    } catch {
      /* not a valid URL */
    }
  }
  return [...out]
}

/** Thrown when a link is a file (vCard, PDF, JSON…), not a web page: never opened in the browser. */
class NotAPageError extends Error {}

async function viaGet(url: string): Promise<string[]> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const type = res.headers.get('content-type') ?? ''
  const disposition = res.headers.get('content-disposition') ?? ''
  if ((type && !/html/i.test(type)) || /attachment/i.test(disposition)) {
    void res.body?.cancel()
    throw new NotAPageError(`not a web page (${type || 'download'})`)
  }
  const html = await res.text()
  const hrefs: string[] = []
  const re = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi
  for (let m; (m = re.exec(html)); ) hrefs.push(m[1] ?? m[2] ?? m[3] ?? '')
  return cleanLinks(hrefs, res.url || url)
}

/** Separate browser session for the scraper: any download it triggers is cancelled silently (no Save dialog). */
let scraperSession: Electron.Session | null = null
function getScraperSession(): Electron.Session {
  if (!scraperSession) {
    scraperSession = session.fromPartition('database-scraper')
    scraperSession.on('will-download', (e, item) => {
      e.preventDefault()
      item.cancel()
    })
  }
  return scraperSession
}

async function viaBrowser(url: string): Promise<string[]> {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { session: getScraperSession(), sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  try {
    win.webContents.setAudioMuted(true)
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    const load = win.loadURL(url, { userAgent: USER_AGENT }).catch((err: Error & { code?: string }) => {
      if (err.code !== 'ERR_ABORTED') throw err // redirects abort the first load
    })
    await Promise.race([load, sleep(BROWSER_TIMEOUT_MS).then(() => Promise.reject(new Error('Page load timed out')))])
    await sleep(RENDER_WAIT_MS)
    const hrefs = (await win.webContents.executeJavaScript('[...document.links].map((a) => a.href)')) as string[]
    return cleanLinks(hrefs, win.webContents.getURL() || url)
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

/** Links found on one page (GET, browser if needed). Throws only if both methods fail. */
async function pageLinks(url: string, allowBrowser: boolean): Promise<{ links: string[]; browser: boolean }> {
  let links: string[] = []
  let getError: unknown = null
  try {
    links = await viaGet(url)
  } catch (err) {
    if (err instanceof NotAPageError) return { links: [], browser: false }
    getError = err
  }
  if (links.length >= MIN_LINKS || !allowBrowser) {
    if (!links.length && getError) throw getError
    return { links, browser: false }
  }
  try {
    const rendered = await viaBrowser(url)
    return rendered.length >= links.length ? { links: rendered, browser: true } : { links, browser: false }
  } catch (err) {
    if (links.length) return { links, browser: false }
    throw getError ?? err
  }
}

/** Levels followed below the career page. */
const MAX_DEPTH = 3
/** Safety caps per career page. */
const MAX_PAGES = 300
const MAX_BROWSER_PAGES = 10
/** Time limit per career page: crawling stops and the links found so far are kept. */
const MAX_SCRAPE_MS = 3 * 60_000
const CRAWL_CONCURRENCY = 6
const JUNK_RE =
  /(\/api\/|vcard|\.vcf|download|terms|privacy|cookie|legal|polic|accessibility|login|log-in|signin|sign-in|register|signup|sign-up|blog|news|press|investor|modern-slavery|contact|about)/i

const JOB_PATH_RE = /(job|career|vacanc|position|opening|role|recruit|hiring|opportunit|apply)/i
const SOCIAL_RE = /(^|\.)(facebook|instagram|twitter|x|youtube|tiktok|linkedin|pinterest|threads|reddit|medium|github)\.(com|net)$/i

const hostOf = (url: string): string => new URL(url).hostname.toLowerCase().replace(/^www\./, '')
const onDomain = (host: string, domain: string): boolean => !!domain && (host === domain || host.endsWith(`.${domain}`))

/** Removes the "#…" part, a trailing "/" and "www.", so the same page is kept once. */
function dedupeKey(url: string): string {
  const u = new URL(url)
  u.hash = ''
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, '')
  return u.toString().replace(/\/(\?|$)/, '$1')
}

export interface ScrapeResult {
  links: string[]
  pages: number
  browserPages: number
  failedPages: number
  /** True if the time limit stopped the crawl early. */
  timedOut: boolean
}

/** Every link on the career page and up to 3 levels deeper, without duplicates. Throws only if the career page itself fails. */
export async function scrapeCareerPage(url: string, domain = ''): Promise<ScrapeResult> {
  const found = new Map<string, string>() // dedupe key → URL
  const visited = new Set<string>()
  const add = (links: string[]): string[] => {
    const fresh: string[] = []
    for (const l of links) {
      const k = dedupeKey(l)
      if (found.has(k)) continue
      found.set(k, l)
      fresh.push(l)
    }
    return fresh
  }

  const deadline = Date.now() + MAX_SCRAPE_MS
  let timedOut = false
  const company = domain.toLowerCase().replace(/^www\./, '')
  const startHost = hostOf(url)
  visited.add(dedupeKey(url))
  const first = await pageLinks(url, true)
  let browserPages = first.browser ? 1 : 0
  let failedPages = 0
  const top = add(first.links)
  // Other hosts the career page links to with a job-looking path (the company's job system) may be followed too;
  // social networks never.
  const allowed = new Set([startHost, ...top.filter((l) => JOB_PATH_RE.test(new URL(l).pathname) && !SOCIAL_RE.test(hostOf(l))).map(hostOf)])
  const followable = (l: string): boolean => {
    const h = hostOf(l)
    const u = new URL(l)
    return (allowed.has(h) || onDomain(h, company) || onDomain(h, startHost)) && !JUNK_RE.test(u.pathname) && !visited.has(dedupeKey(l))
  }

  let frontier = top.filter(followable)
  for (let depth = 1; depth <= MAX_DEPTH && frontier.length && visited.size < MAX_PAGES && !timedOut; depth++) {
    const level = frontier.slice(0, MAX_PAGES - visited.size)
    level.forEach((l) => visited.add(dedupeKey(l)))
    const next: string[] = []
    let i = 0
    const worker = async (): Promise<void> => {
      while (i < level.length) {
        if (Date.now() > deadline) {
          timedOut = true
          return
        }
        const page = level[i++]
        try {
          const r = await pageLinks(page, browserPages < MAX_BROWSER_PAGES)
          if (r.browser) browserPages++
          next.push(...add(r.links))
        } catch {
          failedPages++
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(CRAWL_CONCURRENCY, level.length) }, worker))
    frontier = next.filter(followable)
  }

  return { links: [...found.values()], pages: visited.size, browserPages, failedPages, timedOut }
}
