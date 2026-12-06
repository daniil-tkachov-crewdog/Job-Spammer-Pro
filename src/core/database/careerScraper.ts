// Gets every link on a career page: plain GET of the HTML first; if that fails or finds (almost) nothing
// because the page is built by JavaScript, loads it in a hidden browser window and reads the rendered links.
import { BrowserWindow } from 'electron'

const FETCH_TIMEOUT_MS = 20_000
const BROWSER_TIMEOUT_MS = 30_000
const RENDER_WAIT_MS = 3_000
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

async function viaGet(url: string): Promise<string[]> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const html = await res.text()
  const hrefs: string[] = []
  const re = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi
  for (let m; (m = re.exec(html)); ) hrefs.push(m[1] ?? m[2] ?? m[3] ?? '')
  return cleanLinks(hrefs, res.url || url)
}

async function viaBrowser(url: string): Promise<string[]> {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } })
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

/** All links found on the career page. Throws only if both methods fail. */
export async function scrapeCareerPage(url: string): Promise<string[]> {
  let links: string[] = []
  let getError: unknown = null
  try {
    links = await viaGet(url)
  } catch (err) {
    getError = err
  }
  if (links.length >= MIN_LINKS) return links
  try {
    const rendered = await viaBrowser(url)
    return rendered.length >= links.length ? rendered : links
  } catch (err) {
    if (links.length) return links
    throw getError ?? err
  }
}
