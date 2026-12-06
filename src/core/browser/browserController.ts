// Drives the embedded browser shown in the Browser tab (the <webview>), so the user can watch everything the app does.
// The Electron layer calls `attach()` with the webview's webContents once the Browser tab's webview is created.
// Also reports when a manual action (captcha / consent page) is required, shown as a banner in the Browser tab.
// Application forms: runs code in every frame (incl. cross-origin iframes), types like a real keyboard, and attaches
// files to upload fields through Chrome DevTools Protocol (a page script cannot set a file input).
import type { WebContents, WebFrameMain } from 'electron'

type ActionListener = (message: string | null) => void

const LOAD_TIMEOUT_MS = 30_000
const ATTACH_TIMEOUT_MS = 15_000
const POLL_MS = 2_000

let wc: WebContents | null = null
const attachWaiters = new Set<(w: WebContents) => void>()
const actionListeners = new Set<ActionListener>()
/** Set when the user clicks "Done" in the action-required banner. */
let userConfirmed = false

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
    // Links that open a new tab/window (e.g. "Apply" buttons) open in the Browser tab instead.
    w.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) void w.loadURL(url).catch(() => undefined)
      return { action: 'deny' }
    })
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

  /**
   * Opens `url` like `navigate` and returns the HTTP status of the final page (0 if unknown).
   * Throws if the page cannot be loaded (DNS, connection, SSL errors or timeout).
   */
  async navigateWithStatus(url: string, timeoutMs = LOAD_TIMEOUT_MS): Promise<number> {
    const w = await ready()
    let code = 0
    const onNav = (_e: unknown, _url: string, httpResponseCode: number) => (code = httpResponseCode)
    w.on('did-navigate', onNav)
    try {
      await browserController.navigate(url, timeoutMs)
    } finally {
      w.removeListener('did-navigate', onNav)
    }
    return code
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
    userConfirmed = false
    actionListeners.forEach((l) => l(message))
    try {
      while (!signal.aborted) {
        await sleep(POLL_MS, signal)
        if (userConfirmed) return true
        if (!signal.aborted && (await isDone().catch(() => false))) return true
      }
      return false
    } finally {
      actionListeners.forEach((l) => l(null))
    }
  },

  /** The user clicked "Done" in the action-required banner. */
  confirmUserAction(): void {
    userConfirmed = true
  },

  /** Every frame of the current page, main frame first (cross-origin iframes included). */
  async frames(): Promise<WebFrameMain[]> {
    const w = await ready()
    return w.mainFrame.framesInSubtree.filter((f) => !f.detached)
  },

  /** Types text into the focused element like a keyboard would (fires real input events). */
  async insertText(text: string): Promise<void> {
    await (await ready()).insertText(text)
  },

  /**
   * Attaches `filePath` to the file input matching `selector`, searched in the page and in all its iframes.
   * Throws if no such input is found.
   */
  async uploadFile(selector: string, filePath: string): Promise<void> {
    const w = await ready()
    const dbg = w.debugger
    const attachedHere = !dbg.isAttached()
    if (attachedHere) dbg.attach('1.3')
    // Cross-origin iframes are separate targets: auto-attach to them and collect their sessions.
    const sessions: (string | undefined)[] = [undefined]
    const onMessage = (_e: unknown, method: string, params: { sessionId?: string }) => {
      if (method === 'Target.attachedToTarget' && params.sessionId) sessions.push(params.sessionId)
    }
    dbg.on('message', onMessage)
    const find = `(() => {
      const sel = ${JSON.stringify(selector)}
      const walk = (doc) => {
        const el = doc.querySelector(sel)
        if (el) return el
        for (const f of doc.querySelectorAll('iframe, frame')) {
          try { const r = f.contentDocument && walk(f.contentDocument); if (r) return r } catch {}
        }
        return null
      }
      return walk(document)
    })()`
    try {
      await dbg.sendCommand('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true })
      await sleep(300)
      for (const sessionId of sessions) {
        const res = (await dbg.sendCommand('Runtime.evaluate', { expression: find }, sessionId).catch(() => null)) as {
          result?: { objectId?: string; subtype?: string }
        } | null
        const objectId = res?.result?.subtype === 'null' ? undefined : res?.result?.objectId
        if (!objectId) continue
        await dbg.sendCommand('DOM.setFileInputFiles', { files: [filePath], objectId }, sessionId)
        return
      }
      throw new Error('File upload field not found on the page')
    } finally {
      dbg.removeListener('message', onMessage)
      if (attachedHere && dbg.isAttached()) dbg.detach()
    }
  },

  sleep,

  onActionRequired(listener: ActionListener): () => void {
    actionListeners.add(listener)
    return () => actionListeners.delete(listener)
  }
}
