// Application Process step "Create an account": used by the application loop (apply.ts) when a website puts a
// sign-up / log-in wall in front of the application form.
// - Signs up with the Email Connector's address and the fixed password from the step settings. The AI only ever sees a
//   placeholder; the real password is typed in by the app.
// - Account already exists → the AI resets the password through "Forgot password", then carries on.
// - Verification email → reads the mailbox (inbox + spam) until the site's email arrives, asks the AI for the code, link and
//   instructions: a code goes back to the page, otherwise the link is opened.
// - Every account created or used is saved to Account → Storage → Accounts.
import { CREATE_ACCOUNT_NOTE_TEMPLATE, VERIFY_EMAIL_PROMPT_TEMPLATE } from '../../../shared/prompts'
import type { SiteAccountStatus } from '../../../shared/types'
import { aiClient } from '../../ai/aiClient'
import { emailConnector, type EmailWithText } from '../../email/emailConnector'
import { browserController } from '../../browser/browserController'
import { createAccountSettings } from '../../account/createAccountSettings'
import { accountStore } from '../../account/accountStore'
import { logStore } from '../../logs/logStore'
import { fillTemplate } from './entryData'

/** Written by the AI into password fields; replaced with the real password when typed. */
export const PASSWORD_TOKEN = '{{ACCOUNT_PASSWORD}}'

/** How often the mailbox is checked while waiting. */
const POLL_MS = 10_000
/** Emails received this long before the wait started still count (the sign-up click came first; clocks differ). */
const LOOKBACK_MS = 3 * 60_000
const EMAIL_TEXT_CHARS = 4_000
const MAX_EMAILS_PER_ASK = 6

export interface AccountContext {
  email: string
  password: string
  waitMs: number
  /** Added to the "Fill up the forms" prompt. */
  note: string
  /** Email ids already used or judged not to be from the site. */
  seen: Set<string>
}

export interface VerificationEmail {
  code: string
  link: string
  instructions: string
  subject: string
}

const msg = (err: unknown): string => (err instanceof Error ? err.message : String(err))

/** The account context if the step is on and ready, else null (logged when it is on but cannot run). */
export async function loadAccountContext(who: string): Promise<AccountContext | null> {
  const settings = await createAccountSettings.load()
  if (!settings.enabled) return null
  const [email, password] = await Promise.all([emailConnector.address(), createAccountSettings.password()])
  const missing = [!email && 'no mailbox linked in Settings → Email Connector', !password && 'no password set in the step settings'].filter(Boolean)
  if (missing.length) {
    logStore.add('error', `Create an account is off for this application${who}`, `${missing.join('; ')} — log-in / sign-up pages will ask you for help`)
    return null
  }
  return {
    email,
    password,
    waitMs: settings.codeWaitSec * 1000,
    note: fillTemplate(CREATE_ACCOUNT_NOTE_TEMPLATE, { EMAIL: email, PASSWORD: PASSWORD_TOKEN }),
    seen: new Set()
  }
}

/** Replaces the password placeholder with the real password. */
export const withPassword = (value: string, ctx: AccountContext | null): string =>
  ctx && value.includes(PASSWORD_TOKEN) ? value.split(PASSWORD_TOKEN).join(ctx.password) : value

/** Saves the account to Account → Storage → Accounts. Never throws. */
export async function recordAccount(url: string, ctx: AccountContext, status: SiteAccountStatus, who: string): Promise<void> {
  const label = status === 'created' ? 'Account created' : status === 'password_reset' ? 'Account password reset' : 'Logged in to account'
  logStore.add('apply', `${label}${who}`, `${url}\n${ctx.email}`)
  await accountStore.record(url, ctx.email, status).catch((err) => logStore.add('error', 'Could not save the account', msg(err)))
}

const emailBlock = (e: EmailWithText, i: number): string =>
  `[${i}] From: ${e.from}\nSubject: ${e.subject}\nReceived: ${new Date(e.date).toISOString()}\n${e.text.slice(0, EMAIL_TEXT_CHARS) || '(no text)'}`

function parse(output: string): { found: boolean; email: number; code: string; link: string; instructions: string } {
  const start = output.indexOf('{')
  const end = output.lastIndexOf('}')
  const d = JSON.parse(start >= 0 && end > start ? output.slice(start, end + 1) : output) as Record<string, unknown>
  const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
  return { found: d.found === true, email: Number(d.email), code: str(d.code), link: str(d.link), instructions: str(d.instructions) }
}

/**
 * Waits for the website's email (code / link / instructions). `since` = when the account step started (epoch ms).
 * Returns null on timeout or stop. Never throws.
 */
export async function waitForVerificationEmail(
  ctx: AccountContext,
  siteUrl: string,
  expected: string,
  since: number,
  signal: AbortSignal,
  who: string
): Promise<VerificationEmail | null> {
  const task = logStore.task('apply', `Step: Create an account — waiting for the verification email${who}`, `${ctx.email}\n${expected}`)
  const end = Date.now() + ctx.waitMs
  let lastError = ''
  while (!signal.aborted && Date.now() < end) {
    try {
      const emails = (await emailConnector.newEmails(since - LOOKBACK_MS, ctx.seen)).slice(0, MAX_EMAILS_PER_ASK)
      if (emails.length) {
        const prompt = fillTemplate(VERIFY_EMAIL_PROMPT_TEMPLATE, { SITE: siteUrl, EXPECTED: expected || '—', EMAILS: emails.map(emailBlock).join('\n\n') })
        const ai = logStore.task('ai', `AI task: read the verification email${who}`, prompt)
        const res = await aiClient.ask(prompt, signal)
        ai.end('done')
        logStore.add('ai', `AI output (${res.model}): verification email${who}`, res.output)
        const r = parse(res.output)
        const hit = r.found ? emails[r.email] : undefined
        if (hit && (r.code || r.link || r.instructions)) {
          ctx.seen.add(hit.id)
          task.end('done', { details: `${hit.subject}\nCode: ${r.code || '—'}\nLink: ${r.link || '—'}\nInstructions: ${r.instructions || '—'}` })
          return { code: r.code, link: r.link, instructions: r.instructions, subject: hit.subject }
        }
        // None of these is the site's email: do not send them again.
        emails.forEach((e) => ctx.seen.add(e.id))
      }
    } catch (err) {
      if (signal.aborted) break
      if (msg(err) !== lastError) logStore.add('error', `Could not read the mailbox${who}`, msg(err))
      lastError = msg(err)
    }
    await browserController.sleep(POLL_MS, signal)
  }
  task.end(signal.aborted ? 'stopped' : 'failed', { details: signal.aborted ? 'Stopped' : `No verification email within ${Math.round(ctx.waitMs / 1000)}s` })
  return null
}
