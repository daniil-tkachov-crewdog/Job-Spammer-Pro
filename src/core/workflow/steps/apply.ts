// Application Process steps, for one job advert, all shown live in the Browser tab and written to the logs:
// 1 "Click the Apply button" — opens the advert and clicks its Apply button (found by text, no AI cost).
// 2 "Fill up the forms" — page by page: reads every form field and button (all frames, iframes included) as text,
//   asks the AI what to fill/select/tick/click, and does it. No screenshots are ever sent to the AI.
// 3 "Upload CV file" — attaches the customised CV PDF to the upload field the AI picked (Chrome DevTools Protocol).
// 4 "Finish application process" — the AI clicks Submit and reports when the page confirms the application.
// Login / account creation / captcha: shows the "action required" banner and waits for the user.
import { basename } from 'node:path'
import type { WebFrameMain } from 'electron'
import { FORM_FIELD_OPTIONS } from '../../../shared/options'
import { aiClient } from '../../ai/aiClient'
import { browserController } from '../../browser/browserController'
import { logStore } from '../../logs/logStore'
import { getCandidateData } from '../../cv/candidateData'
import { personalInfoStore } from '../../account/personalInfoStore'
import { workflowSettings } from '../workflowSettings'
import { fillTemplate } from './entryData'

export interface ApplyJob {
  /** Job advert URL. */
  url: string
  /** Shown in the logs, e.g. the company name. */
  label?: string
  /** Customised CV PDF to upload, or null if there is none. */
  cvPath: string | null
  /** Called once with the result and its note / reason (used by the workflow report). */
  onFinish?: (result: ApplyResult, details?: string) => void
}

export type ApplyResult = 'submitted' | 'needs_user' | 'cannot_apply' | 'failed' | 'stopped'

/** Most form pages the AI may go through for one application. */
const MAX_PAGES = 20
// Stuck handling, in order: 1. read the FULL page (all text + every clickable element) and try again,
// 2. still stuck → ask the user for help in the Browser tab, then carry on.
/** Same page (same fields and values) seen this many times, in a row or in a loop = stuck → full page read. */
const STUCK_PAGE = 2
/** …and this many times (even with the full page read) = ask the user for help. */
const MAX_SAME_PAGE = 3
/** The same action on the same field failing this many times = stuck → full page read. */
const STUCK_ACTION_FAILURES = 2
/** …and this many times = ask the user for help. */
const MAX_SAME_ACTION_FAILURES = 3
/** Page text sent to the AI: normal / full page read. */
const PAGE_TEXT_CHARS = 1_500
const FULL_PAGE_TEXT_CHARS = 15_000
/** Extra clickable elements (custom radios, option cards, labels…) added in a full page read, per frame. */
const MAX_CLICKABLES = 150
const MAX_AI_FAILURES = 2
const MAX_USER_WAITS = 3
const LOAD_TIMEOUT_MS = 120_000
const SETTLE_MAX_MS = 30_000
const SETTLE_POLL_MS = 500
const SETTLE_STABLE_POLLS = 3
/** Safety cap on fields sent to the AI for one page. */
const MAX_FIELDS = 250
const MAX_HISTORY_LINES = 60

/** Frames that are captchas / ads: never read or touched. */
const SKIP_FRAME = /recaptcha|hcaptcha|challenges\.cloudflare|turnstile|doubleclick|googlesyndication|youtube\.com\/embed/i

const ELEMENTS = `input, textarea, select, button, a, [role=button], [role=combobox], [role=option], [role=radio], [role=checkbox], [role=switch], [role=menuitem], [contenteditable=true]`

// Runs in one frame: tags every form field / button with data-jsp-id and describes them as text.
// FULL (stuck mode): all of the page text, hidden custom radios / checkboxes, and every other clickable element.
const SNAPSHOT_JS = (frame: number, main: boolean, full: boolean): string => `(() => {
  const F = ${frame}, MAIN = ${main}, FULL = ${full}, MAX = 200
  for (const el of document.querySelectorAll('[data-jsp-id]')) el.removeAttribute('data-jsp-id')
  const clean = (s, n = 120) => String(s || '').replace(/\\s+/g, ' ').trim().slice(0, n)
  const shown = (el) => {
    if (!el) return false
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'
  }
  const byId = (id) => { try { return document.getElementById(id) } catch { return null } }
  const textOf = (el) => clean(el.innerText || el.textContent || el.value || el.getAttribute('aria-label') || el.title, 100)
  const labelOf = (el) => {
    const parts = []
    const lb = el.getAttribute('aria-labelledby')
    if (lb) parts.push(lb.split(/\\s+/).map((i) => (byId(i) || {}).innerText || '').join(' '))
    if (el.id) { try { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) parts.push(l.innerText) } catch {} }
    const wrap = el.closest('label'); if (wrap) parts.push(wrap.innerText)
    parts.push(el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.title)
    let label = clean([...new Set(parts.filter(Boolean).map((p) => clean(p)))].join(' / '))
    // No label: nearest text next to the field, or its container's text if it holds only this field.
    const near = (n) => [n.previousElementSibling, n.nextElementSibling]
      .map((s) => (s && !s.matches('input, select, textarea, button') && !s.querySelector('input, select, textarea') ? clean(s.innerText, 100) : '')).find(Boolean) || ''
    for (let n = el, i = 0; !label && n && i < 4; i++) {
      label = near(n)
      n = n.parentElement
      if (!label && n && n.querySelectorAll('input, select, textarea').length <= 1) label = clean(n.innerText, 150)
    }
    return label || clean(el.name)
  }
  // Question text of a radio / checkbox group.
  const questionOf = (el) => {
    const fs = el.closest('fieldset'), lg = fs && fs.querySelector('legend')
    if (lg) return clean(lg.innerText, 200)
    const g = el.closest('[role=radiogroup], [role=group]')
    if (g) { const t = g.getAttribute('aria-label') || ((g.getAttribute('aria-labelledby') || '').split(/\\s+/).map((i) => (byId(i) || {}).innerText || '').join(' ')); if (clean(t)) return clean(t, 200) }
    if (el.name) {
      let n = el
      for (let i = 0; n && i < 6; i++) {
        n = n.parentElement
        if (n && n.querySelectorAll('input[name="' + CSS.escape(el.name) + '"]').length > 1) {
          const p = n.previousElementSibling
          return clean((p && p.innerText) || n.innerText, 200)
        }
      }
    }
    return ''
  }
  const ACTION = /apply|next|continue|submit|review|send|start|upload|attach|resume|\\bcv\\b|sign ?in|log ?in|create|register|guest|skip|accept|agree|allow|proceed|confirm|finish|save|add/i
  const fields = []
  let n = 0
  for (const el of document.querySelectorAll(${JSON.stringify(ELEMENTS)})) {
    if (fields.length >= MAX) break
    const tag = el.tagName.toLowerCase(), role = el.getAttribute('role') || ''
    const type = (el.getAttribute('type') || '').toLowerCase()
    if (tag === 'input' && type === 'hidden') continue
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue
    const lbl = el.labels && el.labels[0]
    const visible = shown(el) || (tag === 'input' && (type === 'file' || ((type === 'radio' || type === 'checkbox') && (shown(lbl) || (FULL && shown(el.parentElement))))))
    if (!visible) continue
    let kind, label, details = []
    if (tag === 'a' || ((tag === 'button' || role === 'button' || role === 'menuitem' || type === 'submit' || type === 'button') && tag !== 'select')) {
      label = textOf(el)
      if (!label) continue
      if (tag === 'a' && !(el.closest('form, [role=dialog], dialog') || (label.length <= 40 && ACTION.test(label)))) continue
      kind = tag === 'a' ? 'link' : 'button'
    } else if (tag === 'select') {
      kind = el.multiple ? 'multi-select' : 'select'
      label = labelOf(el)
      const opts = [...el.options].map((o) => clean(o.text, 60)).filter(Boolean)
      details.push('options: ' + opts.slice(0, 60).join(' | ') + (opts.length > 60 ? ' | …' : ''))
      const cur = el.selectedOptions[0]; if (cur && el.selectedIndex > 0) details.push('selected: "' + clean(cur.text, 60) + '"')
    } else if (type === 'radio' || type === 'checkbox' || role === 'radio' || role === 'checkbox' || role === 'switch') {
      kind = type || role
      label = labelOf(el)
      const q = questionOf(el); if (q && q !== label) details.push('question: "' + q + '"')
      const on = type ? el.checked : el.getAttribute('aria-checked') === 'true'
      details.push(on ? 'checked' : 'not checked')
    } else if (type === 'file') {
      kind = 'file'
      label = labelOf(el) || 'file upload'
      details.push(el.files && el.files.length ? 'has file: ' + el.files[0].name : 'empty')
      if (el.accept) details.push('accepts: ' + el.accept)
    } else if (role === 'option') {
      kind = 'option'
      label = textOf(el)
      if (el.getAttribute('aria-selected') === 'true') details.push('selected')
    } else {
      kind = role === 'combobox' ? 'combobox' : tag === 'textarea' ? 'textarea' : el.isContentEditable ? 'textarea' : type || 'text'
      label = labelOf(el)
      const v = el.isContentEditable ? el.innerText : el.value
      if (v) details.push('value: "' + clean(v, 80) + '"')
      if (el.getAttribute('aria-expanded') === 'true') details.push('open')
    }
    if (el.required || el.getAttribute('aria-required') === 'true') details.push('required')
    if (el.getAttribute('aria-invalid') === 'true') details.push('INVALID')
    const id = 'f' + F + 'e' + n++
    el.setAttribute('data-jsp-id', id)
    fields.push({ id, kind, label: clean(label), details: details.join('; ') })
  }
  if (FULL) {
    // Custom controls built from divs / spans / labels: anything that looks clickable and is not a field already.
    let extra = 0
    const tagged = (e) => e.closest('[data-jsp-id]') || e.querySelector('[data-jsp-id]')
    for (const el of document.querySelectorAll('label, li, div, span, p, td, [onclick], [tabindex]')) {
      if (extra >= ${MAX_CLICKABLES}) break
      if (!shown(el) || tagged(el)) continue
      const pointer = getComputedStyle(el).cursor === 'pointer'
      if (!pointer && !el.hasAttribute('onclick') && !(el.hasAttribute('tabindex') && el.getAttribute('tabindex') !== '-1') && el.tagName !== 'LABEL') continue
      // Only the innermost clickable element.
      if ([...el.children].some((c) => shown(c) && getComputedStyle(c).cursor === 'pointer' && clean(c.innerText))) continue
      const label = clean(el.innerText, 150)
      if (!label) continue
      const q = questionOf(el)
      const id = 'f' + F + 'e' + n++
      el.setAttribute('data-jsp-id', id)
      fields.push({ id, kind: 'clickable', label, details: q && q !== label ? 'question: "' + q + '"' : '' })
      extra++
    }
  }
  const visibleText = (sel, max) => [...document.querySelectorAll(sel)].filter(shown).map((e) => clean(e.innerText, 150)).filter(Boolean).slice(0, max)
  const captcha = [...document.querySelectorAll('iframe')].some((f) => {
    const src = f.src || ''
    if (!/recaptcha\\/api2\\/anchor|hcaptcha|challenges\\.cloudflare/.test(src) || /size=invisible/.test(src)) return false
    const r = f.getBoundingClientRect(); return r.width > 50 && r.height > 30
  })
  return {
    url: location.href,
    title: document.title,
    headings: MAIN ? visibleText('h1, h2, h3', 8) : [],
    errors: visibleText('[role=alert], .error, .errors, .invalid-feedback, .field-error, [class*="error-message"], [class*="errorMessage"]', 10),
    text: MAIN || FULL ? clean(document.body ? document.body.innerText : '', FULL ? ${FULL_PAGE_TEXT_CHARS} : ${PAGE_TEXT_CHARS}) : '',
    captcha,
    fields
  }
})()`

// Runs in one frame: acts on the element tagged `id`.
const ACT_JS = (id: string, op: string, value: unknown): string => `(() => {
  const el = document.querySelector('[data-jsp-id="${id}"]')
  if (!el) return { ok: false, error: 'element not found' }
  const op = ${JSON.stringify(op)}, value = ${JSON.stringify(value ?? null)}
  const fire = (t) => el.dispatchEvent(new Event(t, { bubbles: true }))
  try { el.scrollIntoView({ block: 'center' }) } catch {}
  if (op === 'focus') {
    el.focus()
    if (el.isContentEditable) document.getSelection().selectAllChildren(el)
    else if (typeof el.select === 'function') { try { el.select() } catch {} }
    return { ok: true }
  }
  if (op === 'set') {
    if (el.isContentEditable) { el.innerText = value; fire('input'); return { ok: true } }
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    fire('input'); fire('change')
    return { ok: true }
  }
  if (op === 'commit') {
    fire('change'); el.blur()
    return { ok: true, value: String((el.isContentEditable ? el.innerText : el.value) || '').slice(0, 200) }
  }
  if (op === 'select') {
    if (!(el instanceof HTMLSelectElement)) return { ok: false, error: 'not a dropdown' }
    const want = String(value).trim().toLowerCase()
    const opts = [...el.options]
    const o = opts.find((x) => x.text.trim().toLowerCase() === want) || opts.find((x) => x.value.toLowerCase() === want) ||
      opts.find((x) => x.text.trim().toLowerCase().includes(want)) || opts.find((x) => want.includes(x.text.trim().toLowerCase()) && x.text.trim())
    if (!o) return { ok: false, error: 'option not found: ' + value }
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, o.value)
    fire('input'); fire('change')
    return { ok: true, value: o.text.trim() }
  }
  if (op === 'check') {
    const want = value === true || value === 'true'
    const cur = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.getAttribute('aria-checked') === 'true'
    if (cur !== want) {
      const hidden = getComputedStyle(el).display === 'none' || el.getBoundingClientRect().width === 0
      ;(hidden && el.labels && el.labels[0] ? el.labels[0] : el).click()
    }
    const now = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.getAttribute('aria-checked') === 'true'
    return { ok: now === want, error: now === want ? undefined : 'could not change it' }
  }
  if (op === 'click') {
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }))
    el.click()
    return { ok: true }
  }
  return { ok: false, error: 'unknown action ' + op }
})()`

// Runs in one frame: clicks the job advert's Apply button if one is found. Returns its text or null.
const CLICK_APPLY_JS = `(() => {
  const RE = /^(apply|apply now|apply here|apply online|apply for (this|the) (job|role|position|vacancy)|apply to (this|the) (job|role|position)|start (your )?application|begin application|submit (your )?application|i'm interested|easy apply)$/i
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' }
  const label = (el) => (el.innerText || el.textContent || el.value || el.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim()
  const el = [...document.querySelectorAll('a, button, [role=button], input[type=submit], input[type=button]')].find((e) => shown(e) && RE.test(label(e)))
  if (!el) return null
  el.scrollIntoView({ block: 'center' })
  el.click()
  return label(el)
})()`

const PAGE_STATE_JS = `document.readyState + ':' + document.querySelectorAll(${JSON.stringify(ELEMENTS)}).length + ':' + location.href`

interface Field {
  id: string
  kind: string
  label: string
  details: string
}

interface FrameSnapshot {
  url: string
  title: string
  headings: string[]
  errors: string[]
  text: string
  captcha: boolean
  fields: Field[]
}

interface PageSnapshot {
  url: string
  page: string
  fields: Field[]
  /** Field id → frame it lives in. */
  frameOf: Map<string, WebFrameMain>
  captcha: boolean
  /** Same signature = same page with the same values (used to detect being stuck). */
  signature: string
}

type AiAction = { type: 'fill' | 'select' | 'check' | 'choose' | 'upload_cv' | 'click'; id: string; value?: unknown }

interface AiAnswer {
  status: 'continue' | 'submitted' | 'needs_user' | 'cannot_apply'
  note: string
  actions: AiAction[]
}

/** Added to the prompt in stuck mode (also when the user has their own saved prompt). */
const STUCK_NOTE = `

STUCK MODE: the earlier tries did not get past this page. This time you get the FULL page text and every clickable element
("clickable" = custom radio buttons, option cards, labels, list items…).
- Read the whole page text: find every question that is not answered yet (especially required "*" ones) and every error message.
- Answer each question. Opinion / personality / scenario questions have no wrong answer: pick the best fitting option.
- If a radio / checkbox cannot be ticked with "check", use {"type": "choose", "id": "..."} on the option's own
  "clickable" element (its text is the option). "choose" does not leave the page, so several may come before the final "click".
- Then end with ONE "click" on the button that moves forward.
- If you truly cannot get past this page, return status "needs_user" and say what the user must do in "note".`

const msg = (err: unknown): string => (err instanceof Error ? err.message : String(err))

/** Waits until the page has loaded and its number of fields stopped changing. */
async function settle(signal: AbortSignal): Promise<void> {
  const end = Date.now() + SETTLE_MAX_MS
  let last = ''
  let stable = 0
  while (Date.now() < end && !signal.aborted) {
    await browserController.sleep(SETTLE_POLL_MS, signal)
    const now = await browserController.run<string>(PAGE_STATE_JS).catch(() => '')
    if (now && now === last && now.startsWith('complete')) {
      if (++stable >= SETTLE_STABLE_POLLS) return
    } else {
      stable = 0
      last = now
    }
  }
}

/** Reads the current page: every frame's fields, plus headings / errors / text of the main frame. `full` = stuck mode. */
async function readPage(full = false): Promise<PageSnapshot> {
  const frames = (await browserController.frames()).filter((f) => !SKIP_FRAME.test(f.url))
  const frameOf = new Map<string, WebFrameMain>()
  const fields: Field[] = []
  const errors: string[] = []
  const frameTexts: string[] = []
  let main: FrameSnapshot | null = null
  let captcha = false
  for (const [i, frame] of frames.entries()) {
    const snap = (await frame.executeJavaScript(SNAPSHOT_JS(i, i === 0, full)).catch(() => null)) as FrameSnapshot | null
    if (!snap) continue
    if (i === 0) main = snap
    else if (full && snap.text) frameTexts.push(`Frame ${i} text: ${snap.text}`)
    captcha ||= snap.captcha
    errors.push(...snap.errors)
    for (const f of snap.fields) {
      if (fields.length >= MAX_FIELDS) break
      fields.push(f)
      frameOf.set(f.id, frame)
    }
  }
  const url = main?.url ?? (await browserController.url())
  const page = [
    `URL: ${url}`,
    `Title: ${main?.title || '—'}`,
    `Headings: ${main?.headings.join(' | ') || '—'}`,
    `Error messages: ${[...new Set(errors)].join(' | ') || 'none'}`,
    `Visible captcha: ${captcha ? 'yes' : 'no'}`,
    `Page text (${full ? 'full' : 'start'}): ${main?.text || '—'}`,
    ...frameTexts
  ].join('\n')
  // Extra clickables of a full read are left out, so a full read of the same page has the same signature.
  const signature = url + '\n' + fields.filter((f) => f.kind !== 'clickable').map((f) => `${f.kind}|${f.label}|${f.details}`).join('\n')
  return { url, page, fields, frameOf, captcha, signature }
}

const fieldLine = (f: Field): string => `${f.id} | ${f.kind} | ${f.label || '(no label)'}${f.details ? ` | ${f.details}` : ''}`

function parseAnswer(output: string): AiAnswer {
  const start = output.indexOf('{')
  const end = output.lastIndexOf('}')
  const data = JSON.parse(start >= 0 && end > start ? output.slice(start, end + 1) : output) as Partial<AiAnswer>
  const status = data.status
  if (status !== 'continue' && status !== 'submitted' && status !== 'needs_user' && status !== 'cannot_apply') {
    throw new Error(`Unknown status in AI answer: ${String(status)}`)
  }
  const actions = (Array.isArray(data.actions) ? data.actions : []).filter(
    (a): a is AiAction => !!a && typeof a.id === 'string' && ['fill', 'select', 'check', 'choose', 'upload_cv', 'click'].includes(a.type)
  )
  // Nothing may run after a click: it can leave the page.
  const firstClick = actions.findIndex((a) => a.type === 'click')
  return { status, note: typeof data.note === 'string' ? data.note : '', actions: firstClick >= 0 ? actions.slice(0, firstClick + 1) : actions }
}

/** Personal Information fields ticked in "Fill up the forms" that have an answer, as JSON for the prompt. */
async function personalInfo(): Promise<string> {
  const [info, use] = await Promise.all([personalInfoStore.load(), workflowSettings.loadFormFields()])
  const out: Record<string, string> = {}
  for (const o of FORM_FIELD_OPTIONS) {
    const v = info?.[o.value]?.trim()
    if (use[o.value] && v) out[o.label] = v
  }
  return JSON.stringify(out, null, 2)
}

/** Does one AI action on the page and logs it. Returns a history line, or throws with a readable message. */
async function act(a: AiAction, snap: PageSnapshot, job: ApplyJob, signal: AbortSignal): Promise<string> {
  const field = snap.fields.find((f) => f.id === a.id)
  const frame = snap.frameOf.get(a.id)
  if (!field || !frame) throw new Error(`Unknown field id ${a.id}`)
  const name = `"${field.label || field.id}"`
  const run = async (op: string, value?: unknown): Promise<{ ok: boolean; error?: string; value?: string }> => {
    const r = (await frame.executeJavaScript(ACT_JS(a.id, op, value))) as { ok: boolean; error?: string; value?: string }
    if (!r.ok) throw new Error(`${name}: ${r.error ?? 'failed'}`)
    return r
  }

  switch (a.type) {
    case 'fill': {
      const value = String(a.value ?? '')
      if (/^(date|month|time|datetime-local|week|color|range)$/.test(field.kind)) {
        await run('set', value)
      } else {
        // Type like a keyboard (works with React & co.); fall back to setting the value directly.
        await run('focus')
        await browserController.insertText(value)
        const r = await run('commit')
        if (value && !r.value?.includes(value.slice(0, 20))) await run('set', value)
      }
      logStore.add('apply', `Filled ${name}`, value)
      return `filled ${name} = "${value.slice(0, 80)}"`
    }
    case 'select': {
      const r = await run('select', String(a.value ?? ''))
      logStore.add('apply', `Selected ${name}`, r.value)
      return `selected ${name} = "${r.value}"`
    }
    case 'check': {
      const on = a.value !== false && a.value !== 'false'
      await run('check', on)
      logStore.add('apply', `${on ? 'Ticked' : 'Unticked'} ${name}`)
      return `${on ? 'ticked' : 'unticked'} ${name}`
    }
    case 'upload_cv': {
      if (!job.cvPath) throw new Error(`No CV file to upload into ${name}`)
      const up = logStore.task('cv', 'Step: Upload CV file', `${basename(job.cvPath)} → ${name}`)
      try {
        await browserController.uploadFile(`[data-jsp-id="${a.id}"]`, job.cvPath)
        up.end('done')
        logStore.add('cv', `CV uploaded: ${basename(job.cvPath)}`, `${job.cvPath}\nField: ${name}`)
      } catch (err) {
        up.end('failed')
        throw err
      }
      await browserController.sleep(1_500, signal) // let the site process / parse the file
      return `uploaded CV into ${name}`
    }
    case 'choose': {
      await run('click')
      logStore.add('apply', `Chose ${name}`, snap.url)
      return `chose ${name}`
    }
    case 'click': {
      await run('click')
      logStore.add('apply', `Clicked ${name}`, snap.url)
      return `clicked ${name}`
    }
  }
}

/** Runs the whole application process for one job advert. Never throws. */
export async function applyToJob(job: ApplyJob, signal: AbortSignal, checkpoint: () => Promise<boolean>): Promise<ApplyResult> {
  const who = job.label ? ` — ${job.label}` : ''
  const app = logStore.task('apply', `Application${who}`, job.url)
  const finish = (result: ApplyResult, details?: string): ApplyResult => {
    app.end(result === 'submitted' ? 'done' : result === 'stopped' ? 'stopped' : 'failed', {
      details: `${job.url}\nResult: ${result}${details ? `\n${details}` : ''}`
    })
    try {
      job.onFinish?.(result, details)
    } catch {
      /* the report must never break an application */
    }
    return result
  }

  try {
    if (!job.cvPath) logStore.add('error', `No CV file for this application${who}`, 'Upload fields will be left empty')

    // 1. Click the Apply button.
    if (!(await checkpoint())) return finish('stopped')
    const step1 = logStore.task('apply', `Step: Click the Apply button${who}`, job.url)
    try {
      await browserController.navigate(job.url, LOAD_TIMEOUT_MS)
      await settle(signal)
      let clicked: string | null = null
      for (const frame of (await browserController.frames()).filter((f) => !SKIP_FRAME.test(f.url))) {
        clicked = (await frame.executeJavaScript(CLICK_APPLY_JS).catch(() => null)) as string | null
        if (clicked) break
      }
      if (signal.aborted) return finish('stopped')
      if (clicked) {
        await settle(signal)
        step1.end('done', { details: `Clicked "${clicked}"\n${await browserController.url()}` })
      } else {
        step1.end('done', { details: 'No Apply button found by text — the AI reads the page instead' })
      }
    } catch (err) {
      if (signal.aborted) return finish('stopped')
      step1.end('failed')
      logStore.add('error', `Could not open the job advert${who}`, msg(err))
      return finish('failed', msg(err))
    }

    // 2-4. Fill up the forms, upload the CV, submit — page by page.
    const [template, candidate, personal] = await Promise.all([
      workflowSettings.loadText('applyFormPrompt'),
      getCandidateData().then((c) => c.json),
      personalInfo()
    ])
    logStore.add('data', `Application data ready${who}`, `Candidate data:\n${candidate}\n\nPersonal information:\n${personal}`)
    const history: string[] = []
    const pageSeen = new Map<string, number>()
    const actionFailures = new Map<string, number>()
    let aiFailures = 0
    let userWaits = 0
    /** Stuck mode: read the full page next time. */
    let full = false

    /** Shows the "action required" banner and waits. 'done' = carry on, 'stopped' = workflow stopped, 'limit' = asked too often. */
    const askUser = async (note: string, url: string): Promise<'done' | 'stopped' | 'limit'> => {
      if (++userWaits > MAX_USER_WAITS) return 'limit'
      const message = `Action required: ${note} — click Done when finished`
      logStore.add('action-required', `${message}${who}`, url)
      const ok = await browserController.waitForUser(message, async () => (await browserController.url()) !== url, signal)
      if (!ok) return 'stopped'
      logStore.add('apply', `User action done — continuing${who}`, await browserController.url())
      // A fresh start on whatever page the user left.
      pageSeen.clear()
      actionFailures.clear()
      full = false
      await settle(signal)
      return 'done'
    }
    /** Stuck even with the full page read: asks the user for help. Returns a result to finish with, or null to carry on. */
    const stuckHelp = async (reason: string, url: string, pageNo: number): Promise<ApplyResult | null> => {
      logStore.add('error', `Application stuck${who}`, `${reason}\n${url}`)
      const r = await askUser(`the app is stuck (${reason}) — please finish this page in the Browser tab`, url)
      if (r === 'stopped') return finish('stopped')
      if (r === 'limit') return finish('needs_user', `Stuck: ${reason}`)
      history.push(`page ${pageNo}: the app was stuck (${reason}); the user finished the page`)
      return null
    }
    const goFull = (reason: string, url: string): void => {
      if (full) return
      full = true
      logStore.add('apply', `Stuck — reading the full page and every clickable element${who}`, `${reason}\n${url}`)
    }

    for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {
      if (!(await checkpoint())) return finish('stopped')

      const read = logStore.task('apply', `Step: Fill up the forms — page ${pageNo}${who}`)
      let snap: PageSnapshot
      try {
        snap = await readPage(full)
        const seen = (pageSeen.get(snap.signature) ?? 0) + 1
        pageSeen.set(snap.signature, seen)
        if (seen >= MAX_SAME_PAGE && full) {
          read.end('failed')
          const r = await stuckHelp(`the same page came back ${seen} times`, snap.url, pageNo)
          if (r) return r
          continue
        }
        if (seen >= STUCK_PAGE && !full) {
          goFull(`the same page came back ${seen} times`, snap.url)
          snap = await readPage(true)
        }
      } catch (err) {
        read.end('failed')
        logStore.add('error', `Could not read the application page${who}`, msg(err))
        return finish('failed', msg(err))
      }
      read.end('done', { details: `${snap.url}\n${snap.fields.length} fields and buttons read${full ? ' (full page read)' : ''}` })
      logStore.add('data', `Page ${pageNo}: ${snap.fields.length} fields${full ? ' (full page read)' : ''}${who}`, `${snap.page}\n\n${snap.fields.map(fieldLine).join('\n') || 'No fields'}`)

      const prompt =
        fillTemplate(template, {
          JOB_URL: job.url,
          TODAY: new Date().toISOString().slice(0, 10),
          CANDIDATE_DATA: candidate,
          PERSONAL_INFO: personal,
          CV_FILE: job.cvPath ? basename(job.cvPath) : 'none',
          HISTORY: history.slice(-MAX_HISTORY_LINES).join('\n') || 'none',
          PAGE: snap.page,
          FIELDS: snap.fields.map(fieldLine).join('\n') || 'No fields'
        }) + (full ? STUCK_NOTE : '')
      const ai = logStore.task('ai', `AI task: fill application page ${pageNo}${full ? ' (full page read)' : ''}${who}`, prompt)
      let answer: AiAnswer
      try {
        const res = await aiClient.ask(prompt, signal)
        ai.end('done')
        logStore.add('ai', `AI output (${res.model}${res.webSearch ? ', web search on' : ''}): page ${pageNo}${who}`, res.output)
        answer = parseAnswer(res.output)
      } catch (err) {
        if (signal.aborted) return finish('stopped')
        ai.end('failed')
        logStore.add('error', `AI task failed: fill application page ${pageNo}${who}`, msg(err))
        if (++aiFailures >= MAX_AI_FAILURES) return finish('failed', msg(err))
        continue
      }
      if (signal.aborted) return finish('stopped')

      if (answer.status === 'submitted') {
        const done = logStore.task('apply', `Step: Finish application process${who}`, snap.url)
        done.end('done', { details: answer.note || 'The page confirms the application was sent' })
        logStore.add('data', `Application submitted${who}`, `${job.url}\n${answer.note}`)
        return finish('submitted', answer.note)
      }

      if (answer.status === 'cannot_apply') {
        logStore.add('error', `Cannot apply${who}`, `${answer.note}\n${snap.url}`)
        return finish('cannot_apply', answer.note)
      }

      if (answer.status === 'needs_user') {
        const r = await askUser(answer.note || 'please finish this step in the Browser tab', snap.url)
        if (r === 'stopped') return finish('stopped')
        if (r === 'limit') return finish('needs_user', answer.note)
        history.push(`page ${pageNo}: the user did: ${answer.note}`)
        continue
      }

      // continue: do the actions, the last one usually moves to the next page.
      if (!answer.actions.length) {
        logStore.add('error', `AI gave no actions for page ${pageNo}${who}`, answer.note)
        if (full) {
          const r = await stuckHelp('the AI found nothing to do on this page', snap.url, pageNo)
          if (r) return r
        } else goFull('the AI found nothing to do', snap.url)
        continue
      }
      logStore.add('apply', `Page ${pageNo}: ${answer.actions.length} actions${who}`, answer.note)
      const done: string[] = []
      let stuck = ''
      for (const a of answer.actions) {
        if (!(await checkpoint())) return finish('stopped')
        try {
          done.push(await act(a, snap, job, signal))
          await browserController.sleep(a.type === 'click' ? 0 : 300, signal)
        } catch (err) {
          if (signal.aborted) return finish('stopped')
          logStore.add('error', `Action failed: ${a.type} ${a.id}${who}`, msg(err))
          done.push(`FAILED ${a.type} ${a.id}: ${msg(err)}`)
          const label = snap.fields.find((f) => f.id === a.id)?.label || a.id
          const key = `${a.type} | ${label}`
          const fails = (actionFailures.get(key) ?? 0) + 1
          actionFailures.set(key, fails)
          if (fails >= MAX_SAME_ACTION_FAILURES) {
            stuck = `"${a.type}" on "${label}" failed ${fails} times: ${msg(err)}`
            break
          }
          if (fails >= STUCK_ACTION_FAILURES) goFull(`"${a.type}" on "${label}" failed ${fails} times`, snap.url)
        }
      }
      history.push(`page ${pageNo}: ${done.join('; ')}`)
      if (stuck) {
        const r = await stuckHelp(stuck, snap.url, pageNo)
        if (r) return r
        continue
      }
      await settle(signal)
    }

    logStore.add('error', `Application not finished after ${MAX_PAGES} pages${who}`, job.url)
    return finish('failed', `Not finished after ${MAX_PAGES} pages`)
  } catch (err) {
    if (signal.aborted) return finish('stopped')
    logStore.add('error', `Application error${who}`, msg(err))
    return finish('failed', msg(err))
  }
}
