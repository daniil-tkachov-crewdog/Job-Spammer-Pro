// OpenAI connector: stores the user's API key (encrypted with Electron safeStorage) + chosen model, and checks the connection.
// A successful check also loads the list of models available for the key.
// The plain key never leaves the main process; the UI only gets a masked version + status.
import { safeStorage } from 'electron'
import type { AiConnectionStatus, AiConnectorInfo } from '../../shared/types'
import { localStore } from '../storage/localStore'
import { logStore } from '../logs/logStore'

const KEY = 'ai-connector'
const TEST_URL = 'https://api.openai.com/v1/models'

interface Stored {
  keyName: string
  /** base64 of safeStorage-encrypted key (or of the plain key if encryption is unavailable). */
  apiKey: string
  encrypted: boolean
  model?: string
  /** Missing = on (default). */
  webSearch?: boolean
}

type Listener = (info: AiConnectorInfo) => void

let cache: Stored | null | undefined
let status: AiConnectionStatus = 'missing'
let message: string | undefined
let models: string[] = []
const listeners = new Set<Listener>()

async function stored(): Promise<Stored | null> {
  if (cache === undefined) cache = await localStore.read<Stored>(KEY)
  return cache
}

function decrypt(s: Stored): string {
  const buf = Buffer.from(s.apiKey, 'base64')
  return s.encrypted ? safeStorage.decryptString(buf) : buf.toString('utf-8')
}

function mask(key: string): string {
  return key.length <= 8 ? '••••' : `${key.slice(0, 3)}••••${key.slice(-4)}`
}

async function info(): Promise<AiConnectorInfo> {
  const s = await stored()
  const key = s ? decrypt(s) : ''
  return { keyName: s?.keyName ?? '', maskedKey: key ? mask(key) : '', status, message, model: s?.model ?? '', models, webSearch: s?.webSearch ?? true }
}

async function setStatus(next: AiConnectionStatus, msg?: string): Promise<void> {
  status = next
  message = msg
  const i = await info()
  listeners.forEach((l) => l(i))
}

/** Calls OpenAI with the saved key and updates the status. */
async function test(): Promise<void> {
  const key = await aiSettings.getApiKey()
  models = []
  if (!key) return setStatus('missing')
  await setStatus('checking')
  const task = logStore.task('system', 'AI connector: checking OpenAI connection')
  try {
    const res = await fetch(TEST_URL, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) })
    if (res.ok) {
      const body = (await res.json()) as { data?: { id: string }[] }
      models = (body.data ?? []).map((m) => m.id).sort()
      await setStatus('connected')
      task.end('done', { message: 'AI connector: OpenAI connection OK', details: `${models.length} models available` })
    } else if (res.status === 401 || res.status === 403) {
      await setStatus('invalid', 'OpenAI rejected the API key')
      task.end('failed', { message: 'AI connector: OpenAI rejected the API key', details: `HTTP ${res.status}` })
    } else {
      await setStatus('unverified', `OpenAI returned HTTP ${res.status}`)
      task.end('failed', { message: 'AI connector: could not verify the key', details: `HTTP ${res.status}` })
    }
  } catch (err) {
    await setStatus('unverified', 'Could not reach OpenAI')
    task.end('failed', { message: 'AI connector: could not reach OpenAI', details: String(err) })
  }
}

export const aiSettings = {
  get: info,

  /** Chosen OpenAI model id for core modules that call OpenAI. Null if none chosen. */
  async getModel(): Promise<string | null> {
    return (await stored())?.model || null
  },

  /** Whether AI requests may use OpenAI's web search tool (default on). */
  async getWebSearch(): Promise<boolean> {
    return (await stored())?.webSearch ?? true
  },

  /** Plain API key for core modules that call OpenAI. Null if none saved. */
  async getApiKey(): Promise<string | null> {
    const s = await stored()
    return s ? decrypt(s) || null : null
  },

  async save(keyName: string, apiKey: string, model: string, webSearch: boolean): Promise<AiConnectorInfo> {
    const prev = await stored()
    const newKey = apiKey.trim()
    let next: Stored
    if (newKey) {
      const encrypted = safeStorage.isEncryptionAvailable()
      const data = encrypted ? safeStorage.encryptString(newKey) : Buffer.from(newKey, 'utf-8')
      next = { keyName: keyName.trim(), apiKey: data.toString('base64'), encrypted, model, webSearch }
    } else if (prev) {
      next = { ...prev, keyName: keyName.trim(), model, webSearch }
    } else {
      await setStatus('missing')
      return info()
    }
    await localStore.write(KEY, next)
    cache = next
    logStore.add(
      'system',
      `AI connector saved: "${next.keyName || 'Unnamed key'}"`,
      [newKey ? 'New API key stored' : 'Key unchanged', `Model: ${next.model || 'not chosen'}`, `Web search: ${next.webSearch ? 'on' : 'off'}`].join('\n')
    )
    // Re-check only when the key changed; a name/model change keeps the current status and model list.
    if (newKey) await test()
    else await setStatus(status, message)
    return info()
  },

  /** Checks the saved key in the background at app start. */
  init(): void {
    void test()
  },

  onStatusChange(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
