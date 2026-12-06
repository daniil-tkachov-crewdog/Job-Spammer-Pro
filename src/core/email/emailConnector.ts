// Email connector (Settings → Email Connector): links the user's mailbox over IMAP (Gmail, Outlook, Yahoo, iCloud or any
// IMAP server) with an app password, checks the connection and syncs the newest inbox messages (headers only).
// The password is stored encrypted with Electron safeStorage and never leaves the main process.
// Syncs at app start, every SYNC_EVERY_MS while connected, and on "Sync now".
// "Create an account" reads new emails with their text (inbox + spam) to find verification codes / links.
import { safeStorage } from 'electron'
import { ImapFlow, type MessageStructureObject } from 'imapflow'
import type { EmailConnectionStatus, EmailConnectorInfo, EmailConnectorInput, EmailMessage, EmailProvider } from '../../shared/types'
import { EMAIL_PROVIDERS } from '../../shared/options'
import { localStore } from '../storage/localStore'
import { logStore } from '../logs/logStore'

const KEY = 'email-connector'
/** Newest inbox messages kept after a sync. */
const SYNC_COUNT = 25
const SYNC_EVERY_MS = 5 * 60_000
const TIMEOUT_MS = 20_000

interface Stored {
  provider: EmailProvider
  email: string
  host: string
  port: number
  /** base64 of the safeStorage-encrypted password (or of the plain one if encryption is unavailable). */
  password: string
  encrypted: boolean
}

type Listener = (info: EmailConnectorInfo) => void

let cache: Stored | null | undefined
let status: EmailConnectionStatus = 'missing'
let message: string | undefined
let lastSyncAt: number | null = null
let messages: EmailMessage[] = []
let syncing: Promise<void> | null = null
let timer: ReturnType<typeof setInterval> | null = null
const listeners = new Set<Listener>()

async function stored(): Promise<Stored | null> {
  if (cache === undefined) cache = await localStore.read<Stored>(KEY)
  return cache
}

function decrypt(s: Stored): string {
  const buf = Buffer.from(s.password, 'base64')
  return s.encrypted ? safeStorage.decryptString(buf) : buf.toString('utf-8')
}

/** IMAP server of a provider; 'custom' uses what the user typed. */
function server(provider: EmailProvider, host: string, port: number): { host: string; port: number } {
  const p = EMAIL_PROVIDERS.find((o) => o.value === provider)
  return provider === 'custom' || !p ? { host: host.trim(), port: port || 993 } : { host: p.host, port: p.port }
}

async function info(): Promise<EmailConnectorInfo> {
  const s = await stored()
  return {
    provider: s?.provider ?? 'gmail',
    email: s?.email ?? '',
    host: s?.host ?? '',
    port: s?.port ?? 993,
    hasPassword: !!s?.password,
    status,
    message,
    lastSyncAt,
    syncing: !!syncing,
    messages
  }
}

async function emit(next?: EmailConnectionStatus, msg?: string): Promise<void> {
  if (next) {
    status = next
    message = msg
  }
  const i = await info()
  listeners.forEach((l) => l(i))
}

function client(s: Stored): ImapFlow {
  return new ImapFlow({
    host: s.host,
    port: s.port,
    secure: true,
    auth: { user: s.email, pass: decrypt(s) },
    logger: false,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS * 3
  })
}

/** Connects, reads the newest SYNC_COUNT inbox messages (headers only), logs out. */
async function fetchInbox(s: Stored): Promise<EmailMessage[]> {
  const c = client(s)
  c.on('error', () => undefined) // socket errors after logout must not crash the main process
  await c.connect()
  try {
    const lock = await c.getMailboxLock('INBOX')
    try {
      const total = c.mailbox ? c.mailbox.exists : 0
      if (!total) return []
      const out: EmailMessage[] = []
      for await (const m of c.fetch(`${Math.max(1, total - SYNC_COUNT + 1)}:*`, { uid: true, envelope: true, internalDate: true })) {
        const from = m.envelope?.from?.[0]
        out.push({
          uid: m.uid,
          from: from ? (from.name ? `${from.name} <${from.address ?? ''}>` : from.address ?? '') : '',
          subject: m.envelope?.subject ?? '(no subject)',
          date: new Date(m.envelope?.date ?? m.internalDate ?? 0).getTime()
        })
      }
      return out.sort((a, b) => b.date - a.date)
    } finally {
      lock.release()
    }
  } finally {
    await c.logout().catch(() => c.close())
  }
}

/** An email with its text, read for "Create an account" (verification codes / links). */
export interface EmailWithText {
  /** "<mailbox>:<uid>", unique across the folders read. */
  id: string
  from: string
  subject: string
  date: number
  /** Body as plain text; links kept as "text [url]". */
  text: string
}

const MAX_BODY_BYTES = 300_000
const NEW_MAIL_SCAN = 20

/** The text/plain part (or else text/html) of a message, skipping attachments. */
function textPart(node: MessageStructureObject | undefined, type: string): MessageStructureObject | null {
  if (!node) return null
  if (node.type === type && node.disposition !== 'attachment') return node
  for (const c of node.childNodes ?? []) {
    const r = textPart(c, type)
    if (r) return r
  }
  return null
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, text: string) => ` ${text.replace(/<[^>]+>/g, ' ')} [${href}] `)
    .replace(/<(br|\/p|\/div|\/tr|\/h\d|\/li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

async function streamText(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = []
  for await (const c of stream) chunks.push(typeof c === 'string' ? Buffer.from(c) : (c as Buffer))
  return Buffer.concat(chunks).toString('utf-8')
}

/** Emails received at or after `since` (epoch ms) in the inbox and the spam folder, newest first, minus the ids in `skip`. */
async function fetchNewWithText(s: Stored, since: number, skip: Set<string>): Promise<EmailWithText[]> {
  const c = client(s)
  c.on('error', () => undefined)
  await c.connect()
  try {
    const boxes = ['INBOX']
    const junk = (await c.list().catch(() => [])).find((b) => b.specialUse === '\\Junk')
    if (junk) boxes.push(junk.path)
    const out: EmailWithText[] = []
    for (const box of boxes) {
      const lock = await c.getMailboxLock(box)
      try {
        // IMAP SINCE is day-based: search from the day before, then filter by the exact receive time.
        const uids = await c.search({ since: new Date(since - 86_400_000) }, { uid: true })
        if (!uids || !uids.length) continue
        const metas: { uid: number; from: string; subject: string; date: number; structure?: MessageStructureObject }[] = []
        for await (const m of c.fetch(uids.slice(-NEW_MAIL_SCAN).join(','), { uid: true, envelope: true, internalDate: true, bodyStructure: true }, { uid: true })) {
          const date = new Date(m.internalDate ?? m.envelope?.date ?? 0).getTime()
          if (date < since || skip.has(`${box}:${m.uid}`)) continue
          const from = m.envelope?.from?.[0]
          metas.push({
            uid: m.uid,
            from: from ? (from.name ? `${from.name} <${from.address ?? ''}>` : from.address ?? '') : '',
            subject: m.envelope?.subject ?? '(no subject)',
            date,
            structure: m.bodyStructure
          })
        }
        for (const m of metas) {
          const plain = textPart(m.structure, 'text/plain')
          const part = plain ?? textPart(m.structure, 'text/html')
          let text = ''
          if (part) {
            const d = await c.download(String(m.uid), part.part ?? '1', { uid: true, maxBytes: MAX_BODY_BYTES }).catch(() => null)
            if (d?.content) text = await streamText(d.content)
            if (!plain || /<html|<body|<a\s/i.test(text)) text = htmlToText(text)
          }
          out.push({ id: `${box}:${m.uid}`, from: m.from, subject: m.subject, date: m.date, text })
        }
      } finally {
        lock.release()
      }
    }
    return out.sort((a, b) => b.date - a.date)
  } finally {
    await c.logout().catch(() => c.close())
  }
}

function readable(err: unknown): { status: EmailConnectionStatus; text: string } {
  const e = err as { authenticationFailed?: boolean; responseText?: string; code?: string; message?: string }
  if (e?.authenticationFailed) {
    return { status: 'invalid', text: `Sign-in rejected${e.responseText ? `: ${e.responseText}` : ''} — check the email and app password` }
  }
  if (e?.code === 'ENOTFOUND' || e?.code === 'ECONNREFUSED' || e?.code === 'ETIMEDOUT') {
    return { status: 'unverified', text: `Could not reach the mail server (${e.code})` }
  }
  return { status: 'unverified', text: e?.responseText || e?.message || String(err) }
}

/** Checks the connection and syncs the inbox. Concurrent calls share one run. */
function sync(): Promise<void> {
  if (syncing) return syncing
  syncing = (async () => {
    const s = await stored()
    if (!s?.password) {
      messages = []
      lastSyncAt = null
      return emit('missing')
    }
    if (status !== 'connected') await emit('checking')
    else await emit()
    const task = logStore.task('system', `Email connector: syncing ${s.email}`)
    try {
      messages = await fetchInbox(s)
      lastSyncAt = Date.now()
      task.end('done', { message: `Email connector: ${s.email} synced`, details: `${messages.length} newest inbox messages read` })
      status = 'connected'
      message = undefined
    } catch (err) {
      const r = readable(err)
      task.end('failed', { message: `Email connector: sync failed — ${s.email}`, details: r.text })
      status = r.status
      message = r.text
    }
  })().finally(() => {
    syncing = null
    void emit()
  })
  return syncing
}

function schedule(): void {
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    if (status === 'connected') void sync()
  }, SYNC_EVERY_MS)
}

export const emailConnector = {
  get: info,

  async save(input: EmailConnectorInput): Promise<EmailConnectorInfo> {
    const prev = await stored()
    const email = input.email.trim()
    const pass = input.password.trim()
    const { host, port } = server(input.provider, input.host, input.port)
    if (!email || !host || (!pass && !prev?.password)) {
      await emit('missing', 'Email, password and server are required')
      return info()
    }
    let password = prev?.password ?? ''
    let encrypted = prev?.encrypted ?? false
    if (pass) {
      encrypted = safeStorage.isEncryptionAvailable()
      password = (encrypted ? safeStorage.encryptString(pass) : Buffer.from(pass, 'utf-8')).toString('base64')
    }
    const next: Stored = { provider: input.provider, email, host, port, password, encrypted }
    await localStore.write(KEY, next)
    cache = next
    messages = []
    lastSyncAt = null
    logStore.add('system', `Email connector saved: ${email}`, `Provider: ${input.provider}\nServer: ${host}:${port}\n${pass ? 'New password stored' : 'Password unchanged'}`)
    status = 'missing'
    await sync()
    return info()
  },

  async sync(): Promise<EmailConnectorInfo> {
    await sync()
    return info()
  },

  async disconnect(): Promise<EmailConnectorInfo> {
    const s = await stored()
    await localStore.write<Stored | null>(KEY, null)
    cache = null
    messages = []
    lastSyncAt = null
    logStore.add('system', `Email connector disconnected${s?.email ? `: ${s.email}` : ''}`, 'Saved email and password removed')
    await emit('missing')
    return info()
  },

  /** The linked email address, or '' if no mailbox is linked. */
  async address(): Promise<string> {
    const s = await stored()
    return s?.password ? s.email : ''
  },

  /**
   * Emails (with their text) received at or after `since` (epoch ms), inbox + spam, newest first; ids in `skip` are left out.
   * Throws if no mailbox is linked or the mail server cannot be read.
   */
  async newEmails(since: number, skip: Set<string>): Promise<EmailWithText[]> {
    const s = await stored()
    if (!s?.password) throw new Error('No mailbox linked in Settings → Email Connector')
    try {
      return await fetchNewWithText(s, since, skip)
    } catch (err) {
      throw new Error(readable(err).text)
    }
  },

  /** Newest synced inbox messages (headers only), for core modules. */
  recentMessages(): EmailMessage[] {
    return messages
  },

  /** Checks and syncs the saved mailbox in the background at app start, then every few minutes. */
  init(): void {
    void sync()
    schedule()
  },

  onStatusChange(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
