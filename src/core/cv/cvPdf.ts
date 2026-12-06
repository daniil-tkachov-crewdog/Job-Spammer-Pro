// "Generate PDF customised CV" step, rendering part: turns the AI's CV JSON into an A4 HTML page and prints it to PDF
// in a hidden Electron window (Chromium's own PDF printer, no extra libraries). Text stays selectable for ATS.
import { BrowserWindow } from 'electron'

export interface CvContent {
  /** linkedin is not from the AI: it is copied from the candidate's data as given. */
  personal: { name: string; phone: string; email: string; location: string; nationality: string; linkedin?: string }
  title: string
  summary: string
  skills: { category: string; items: string[] }[]
  experience: { title: string; company: string; location: string; bullets: string[] }[]
  education: { degree: string; school: string; location: string; start: string; end: string }[]
  certifications: string[]
  languages: { language: string; level: string }[]
}

const PRINT_TIMEOUT_MS = 30_000

const esc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const join = (parts: string[], sep: string): string => parts.map((p) => p.trim()).filter(Boolean).map(esc).join(sep)

const section = (title: string, body: string): string => (body ? `<section><h2>${esc(title)}</h2>${body}</section>` : '')

function toHtml(cv: CvContent): string {
  const p = cv.personal
  const linkedin = (p.linkedin ?? '').trim()
  const linkedinHref = /^https?:\/\//i.test(linkedin) ? linkedin : `https://${linkedin}`
  const linkedinText = linkedin.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
  const contact = [join([p.phone, p.email], ' · '), linkedin ? `<a href="${esc(linkedinHref)}">${esc(linkedinText)}</a>` : '', join([p.location, p.nationality], ' · ')]
    .filter(Boolean)
    .join(' · ')

  const skills = cv.skills
    .filter((s) => s.items.length)
    .map((s) => `<p class="skill"><b>${esc(s.category)}:</b> ${join(s.items, ', ')}</p>`)
    .join('')

  const experience = cv.experience
    .map(
      (e) => `<div class="item">
        <div class="row"><span class="what">${esc(e.title)}</span></div>
        <div class="row sub"><span>${esc(e.company)}</span><span>${esc(e.location)}</span></div>
        <ul>${e.bullets.filter((b) => b.trim()).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
      </div>`
    )
    .join('')

  const education = cv.education
    .map(
      (e) => `<div class="item">
        <div class="row"><span class="what">${esc(e.degree)}</span><span>${join([e.start, e.end], ' – ')}</span></div>
        <div class="row sub"><span>${esc(e.school)}</span><span>${esc(e.location)}</span></div>
      </div>`
    )
    .join('')

  const certs = cv.certifications.filter((c) => c.trim()).length
    ? `<ul>${cv.certifications.filter((c) => c.trim()).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`
    : ''

  const languages = cv.languages.length
    ? `<p>${cv.languages.map((l) => `${esc(l.language)}${l.level.trim() ? ` (${esc(l.level)})` : ''}`).join(' · ')}</p>`
    : ''

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(p.name)}</title><style>
    @page { size: A4; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; line-height: 1.35; color: #1a1a1a; }
    header { text-align: center; margin-bottom: 8pt; }
    h1 { margin: 0; font-size: 20pt; letter-spacing: 0.5pt; }
    .headline { margin-top: 2pt; font-size: 12pt; color: #2b4a7a; font-weight: 600; }
    .contact { margin-top: 3pt; font-size: 9.5pt; color: #444; }
    .contact a { color: inherit; text-decoration: none; }
    section { margin-top: 8pt; }
    h2 { margin: 0 0 4pt; padding-bottom: 2pt; font-size: 11pt; text-transform: uppercase; letter-spacing: 0.8pt; color: #2b4a7a; border-bottom: 1px solid #2b4a7a; }
    p { margin: 0 0 3pt; }
    .item { margin-bottom: 6pt; break-inside: avoid; }
    .row { display: flex; justify-content: space-between; gap: 12pt; }
    .what { font-weight: 700; }
    .sub { font-style: italic; color: #444; }
    ul { margin: 2pt 0 0; padding-left: 14pt; }
    li { margin-bottom: 1.5pt; }
  </style></head><body>
    <header>
      <h1>${esc(p.name)}</h1>
      ${cv.title.trim() ? `<div class="headline">${esc(cv.title)}</div>` : ''}
      ${contact ? `<div class="contact">${contact}</div>` : ''}
    </header>
    ${section('Profile', cv.summary.trim() ? `<p>${esc(cv.summary)}</p>` : '')}
    ${section('Skills', skills)}
    ${section('Experience', experience)}
    ${section('Education', education)}
    ${section('Certifications', certs)}
    ${section('Languages', languages)}
  </body></html>`
}

/** Renders the CV as an A4 PDF and returns its bytes. */
export async function renderCvPdf(cv: CvContent): Promise<Buffer> {
  const win = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    webPreferences: { javascript: false, offscreen: true, sandbox: true }
  })
  try {
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('PDF rendering timed out')), PRINT_TIMEOUT_MS))
    const print = (async () => {
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(toHtml(cv))}`)
      return win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true })
    })()
    return await Promise.race([print, timeout])
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}
