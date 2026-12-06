// CV Generation stage, for one job advert. Every step is logged:
// 1 "Get candidate's data" — CV tab fields ticked in the step settings.
// 2 "Get the job description text" — opens the advert in the Browser tab and reads its text.
// 3 "Customise the CV" — the editable AI prompt writes the CV as JSON (forced shape).
// 4 "Generate PDF customised CV" — renders an A4 PDF, saves it as "Fullname[-ID].pdf" in the chosen folder and
//   lists it in Account → Storage. The PDF path is handed to the Application stage.
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { aiClient, type JsonFormat } from '../../ai/aiClient'
import { browserController } from '../../browser/browserController'
import { logStore } from '../../logs/logStore'
import { getCandidateData } from '../../cv/candidateData'
import { cvLibrary } from '../../cv/cvLibrary'
import { cvStore } from '../../cv/cvStore'
import { renderCvPdf, type CvContent } from '../../cv/cvPdf'
import type { JobAdvert } from '../../jobs/jobStore'
import { workflowSettings } from '../workflowSettings'
import { fillTemplate } from './entryData'
import { settle } from './webSearch'

const LOAD_TIMEOUT_MS = 120_000
/** Job descriptions shorter than this are treated as "page not read". */
const MIN_DESCRIPTION_CHARS = 200
const MAX_DESCRIPTION_CHARS = 15_000

const str = { type: 'string' }
const strList = { type: 'array', items: str }
const obj = (props: Record<string, unknown>) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(props),
  properties: props
})

/** Forces the "Customise the CV" answer into the shape the PDF renderer expects. */
const CV_FORMAT: JsonFormat = {
  name: 'cv',
  schema: obj({
    personal: obj({ name: str, phone: str, email: str, location: str, nationality: str }),
    title: str,
    summary: str,
    skills: { type: 'array', items: obj({ category: str, items: strList }) },
    experience: { type: 'array', items: obj({ title: str, company: str, location: str, bullets: strList }) },
    education: { type: 'array', items: obj({ degree: str, school: str, location: str, start: str, end: str }) },
    certifications: strList,
    languages: { type: 'array', items: obj({ language: str, level: str }) }
  })
}

// Reads the job advert text: JobPosting data if the page has it, else the biggest main/article block, else the body.
const READ_DESCRIPTION_JS = `(() => {
  const clean = (s) => String(s || '').replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n+/g, '\\n\\n').trim()
  const parts = []
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const walk = (d) => {
        if (!d || typeof d !== 'object') return
        if (Array.isArray(d)) return d.forEach(walk)
        if (String(d['@type']).includes('JobPosting') && d.description) {
          const div = document.createElement('div'); div.innerHTML = d.description
          parts.push(clean([d.title, div.innerText || div.textContent].filter(Boolean).join('\\n\\n')))
        }
        if (d['@graph']) walk(d['@graph'])
      }
      walk(JSON.parse(s.textContent))
    } catch {}
  }
  const blocks = [...document.querySelectorAll('main, article, [role=main]')].map((e) => clean(e.innerText))
  const best = blocks.sort((a, b) => b.length - a.length)[0] || ''
  const body = clean(document.body ? document.body.innerText : '')
  const page = best.length >= 500 ? best : body
  const posting = parts.sort((a, b) => b.length - a.length)[0] || ''
  return posting.length >= 500 ? posting : page.length > posting.length ? page : posting
})()`

const msg = (err: unknown): string => (err instanceof Error ? err.message : String(err))
const asStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const asRec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

function parseCv(output: string): CvContent {
  const start = output.indexOf('{')
  const end = output.lastIndexOf('}')
  const d = asRec(JSON.parse(start >= 0 && end > start ? output.slice(start, end + 1) : output))
  const p = asRec(d.personal)
  const cv: CvContent = {
    personal: { name: asStr(p.name), phone: asStr(p.phone), email: asStr(p.email), location: asStr(p.location), nationality: asStr(p.nationality) },
    title: asStr(d.title),
    summary: asStr(d.summary),
    skills: asList(d.skills).map((s) => ({ category: asStr(asRec(s).category), items: asList(asRec(s).items).map(asStr).filter(Boolean) })),
    experience: asList(d.experience).map((e) => {
      const r = asRec(e)
      return { title: asStr(r.title), company: asStr(r.company), location: asStr(r.location), bullets: asList(r.bullets).map(asStr).filter(Boolean) }
    }),
    education: asList(d.education).map((e) => {
      const r = asRec(e)
      return { degree: asStr(r.degree), school: asStr(r.school), location: asStr(r.location), start: asStr(r.start), end: asStr(r.end) }
    }),
    certifications: asList(d.certifications).map(asStr).filter(Boolean),
    languages: asList(d.languages).map((l) => ({ language: asStr(asRec(l).language), level: asStr(asRec(l).level) })).filter((l) => l.language)
  }
  if (!cv.experience.length && !cv.summary) throw new Error('The AI answer has no CV content')
  return cv
}

/** "Fullname[-ID].pdf" with characters that are not allowed in file names removed. */
function fileNameOf(name: string, withId: boolean): string {
  const base = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().replace(/\s+/g, '-') || 'CV'
  return `${base}${withId ? `-${randomUUID().slice(0, 8)}` : ''}.pdf`
}

/** Runs the CV Generation stage for one job. Returns the saved PDF path, or null if it failed / was stopped. Never throws. */
export async function generateCv(job: JobAdvert, signal: AbortSignal, checkpoint: () => Promise<boolean>): Promise<string | null> {
  const who = ` — ${job.company}${job.title ? `: ${job.title}` : ''}`
  const stage = logStore.task('cv', `CV generation${who}`, job.url)
  const fail = (step: { end: (o: 'failed') => void }, title: string, err: unknown): null => {
    step.end('failed')
    logStore.add('error', `${title}${who}`, msg(err))
    stage.end('failed')
    return null
  }

  try {
    // 1. Get candidate's data.
    if (!(await checkpoint())) return null
    const step1 = logStore.task('cv', `Step: Get candidate's data${who}`)
    const candidate = await getCandidateData(true)
    if (candidate.json === '{}') return fail(step1, "No candidate's data", 'Fill in the CV tab (and tick its fields in "Get candidate\'s data")')
    step1.end('done', { details: `Career change mode: ${candidate.careerChangeMode ? 'ON' : 'OFF'}\n\n${candidate.json}` })

    // 2. Get the job description text.
    if (!(await checkpoint())) return null
    const step2 = logStore.task('cv', `Step: Get the job description text${who}`, job.url)
    let description: string
    try {
      await browserController.navigate(job.url, LOAD_TIMEOUT_MS)
      await settle(signal)
      if (signal.aborted) return null
      description = ((await browserController.run<string>(READ_DESCRIPTION_JS)) ?? '').slice(0, MAX_DESCRIPTION_CHARS)
      if (description.length < MIN_DESCRIPTION_CHARS) throw new Error(`Only ${description.length} characters of text on the page`)
    } catch (err) {
      if (signal.aborted) return null
      return fail(step2, 'Could not read the job description', err)
    }
    step2.end('done', { details: `${description.length} characters\n\n${description}` })

    // 3. Customise the CV.
    if (!(await checkpoint())) return null
    const prompt = fillTemplate(await workflowSettings.loadText('customiseCvPrompt'), {
      JOB_DESCRIPTION: description,
      CANDIDATE_DATA: candidate.json,
      CAREER_CHANGE_MODE: candidate.careerChangeMode ? 'ON' : 'OFF',
      TODAY: new Date().toISOString().slice(0, 10)
    })
    const step3 = logStore.task('ai', `AI task: Customise the CV${who}`, prompt)
    let cv: CvContent
    try {
      const res = await aiClient.ask(prompt, signal, CV_FORMAT)
      logStore.add('ai', `AI output (${res.model}${res.webSearch ? ', web search on' : ''}): CV${who}`, res.output)
      cv = parseCv(res.output)
    } catch (err) {
      if (signal.aborted) return null
      return fail(step3, 'AI task failed: Customise the CV', err)
    }
    step3.end('done')
    // LinkedIn goes on the CV exactly as given in the CV tab (if ticked in "Get candidate's data"), not via the AI.
    const given = JSON.parse(candidate.json) as { linkedin?: unknown; skills?: unknown }
    const linkedin = given.linkedin
    if (typeof linkedin === 'string' && linkedin.trim()) cv.personal.linkedin = linkedin.trim()
    // Skills typed in the CV tab always go on the CV: any the AI left out are added to the first category.
    const onCv = new Set(cv.skills.flatMap((s) => s.items.map((i) => i.toLowerCase())))
    const missingSkills = asList(given.skills).map(asStr).filter((s) => s && !onCv.has(s.toLowerCase()))
    if (missingSkills.length) {
      if (cv.skills.length) cv.skills[0].items.unshift(...missingSkills)
      else cv.skills.push({ category: 'Skills', items: missingSkills })
    }

    // 4. Generate the PDF and save it.
    if (!(await checkpoint())) return null
    const step4 = logStore.task('cv', `Step: Generate PDF customised CV${who}`)
    try {
      const [settings, profile, dir] = await Promise.all([workflowSettings.loadPdfCv(), cvStore.load(), cvLibrary.storageDir()])
      const fileName = fileNameOf(profile?.name?.trim() || cv.personal.name, settings.idGeneration)
      const filePath = join(dir, fileName)
      await fs.writeFile(filePath, await renderCvPdf(cv))
      await cvLibrary.add({ fileName, filePath, jobDescription: description, jobUrl: job.url })
      step4.end('done', { details: filePath })
      stage.end('done', { details: `${job.url}\nCV: ${filePath}` })
      logStore.add('cv', `CV ready: ${fileName}${who}`, filePath)
      return filePath
    } catch (err) {
      if (signal.aborted) return null
      return fail(step4, 'Could not generate the PDF CV', err)
    }
  } catch (err) {
    if (signal.aborted) return null
    logStore.add('error', `CV generation error${who}`, msg(err))
    stage.end('failed')
    return null
  }
}
