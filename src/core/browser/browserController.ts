// Drives the embedded browser shown in the Browser tab (the <webview>), so the user can watch everything the app does.
// The Electron layer calls `attach()` with the webview's webContents once the Browser tab's webview is created.
// Also reports when a manual action (captcha / consent page) is required, shown as a banner in the Browser tab.
import type { WebContents } from 'electron'

type ActionListener = (message: string | null) => void

const LOAD_TIMEOUT_MS = 30_000
const ATTACH_TIMEOUT_MS = 15_000
const POLL_MS = 2_000

let wc: WebContents | null = null
const attachWaiters = new Set<(w: WebContents) => void>()
const actionListeners = new Set<ActionListener>()

const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true })
  })

async function ready(): Promise<WebContents> {
  if (wc && !wc.isDestroyed()) return wc
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      attachWaiters.delete(done)
      reject(new Error('Browser tab is not ready'))
    }, ATTACH_TIMEOUT_MS)
    const done = (w: WebContents) => (clearTimeout(t), resolve(w))
    attachWaiters.add(done)
  })
}

export const browserController = {
  attach(w: WebContents): void {
    wc = w
    w.once('destroyed', () => wc === w && (wc = null))
    attachWaiters.forEach((f) => f(w))
    attachWaiters.clear()
  },

  /** Opens `url` in the Browser tab and waits until the page has loaded (default timeout 30 s). */
  async navigate(url: string, timeoutMs = LOAD_TIMEOUT_MS): Promise<void> {
    const w = await ready()
    const load = w.loadURL(url).catch((err: Error & { code?: string }) => {
      // Redirects abort the first load; the final page still loads.
      if (err.code !== 'ERR_ABORTED') throw err
    })
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`Page load timed out: ${url}`)), timeoutMs))
    await Promise.race([load, timeout])
  },

  /** Runs JavaScript in the current page and returns its result. */
  async run<T>(code: string): Promise<T> {
    return (await ready()).executeJavaScript(code) as Promise<T>
  },

  async url(): Promise<string> {
    return (await ready()).getURL()
  },

  /**
   * Shows the "action required" banner and waits until `isDone()` is true (checked every 2 s) or the run is stopped.
   * Returns false if stopped.
   */
  async waitForUser(message: string, isDone: () => Promise<boolean>, signal: AbortSignal): Promise<boolean> {
    actionListeners.forEach((l) => l(message))
    try {
      while (!signal.aborted) {
        await sleep(POLL_MS, signal)
        if (!signal.aborted && (await isDone().catch(() => false))) return true
      }
      return false
    } finally {
      actionListeners.forEach((l) => l(null))
    }
  },

  sleep,

  onActionRequired(listener: ActionListener): () => void {
    actionListeners.add(listener)
    return () => actionListeners.delete(listener)
  }
}
