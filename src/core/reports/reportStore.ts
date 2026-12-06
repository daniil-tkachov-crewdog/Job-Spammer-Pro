// Saved workflow reports (Dashboard → report under the form). Each report is one JSON file in the "reports"
// folder inside the storage folder (the CV storage folder from the "Generate PDF customised CV" step settings,
// default <userData>/cvs = "Job Spammer Storage"). The path of the latest report is kept so the Dashboard can show it.
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { WorkflowReport } from '../../shared/types'
import { cvLibrary } from '../cv/cvLibrary'
import { localStore } from '../storage/localStore'

const LAST_KEY = 'last-workflow-report'

const listeners = new Set<(report: WorkflowReport) => void>()

const pad = (n: number): string => String(n).padStart(2, '0')

/** e.g. report-2026-12-06_13-10-43.json (local time). */
function fileName(ts: number): string {
  const d = new Date(ts)
  return `report-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.json`
}

export const reportStore = {
  /** <storage>/reports, created if missing. */
  async dir(): Promise<string> {
    const dir = join(await cvLibrary.storageDir(), 'reports')
    await fs.mkdir(dir, { recursive: true })
    return dir
  },

  /** Writes the report file, remembers it as the latest and notifies the UI. Returns the saved report. */
  async save(report: WorkflowReport): Promise<WorkflowReport> {
    const filePath = join(await reportStore.dir(), fileName(report.finishedAt))
    const saved = { ...report, filePath }
    await fs.writeFile(filePath, JSON.stringify(saved, null, 2), 'utf-8')
    await localStore.write(LAST_KEY, filePath)
    listeners.forEach((l) => l(saved))
    return saved
  },

  /** Every report in <storage>/reports, newest first. Unreadable files are skipped. */
  async list(): Promise<WorkflowReport[]> {
    const dir = await reportStore.dir()
    const names = (await fs.readdir(dir)).filter((f) => f.endsWith('.json'))
    const reports: WorkflowReport[] = []
    for (const name of names) {
      try {
        const filePath = join(dir, name)
        reports.push({ ...(JSON.parse(await fs.readFile(filePath, 'utf-8')) as WorkflowReport), filePath })
      } catch {
        /* skip a broken file */
      }
    }
    return reports.sort((a, b) => b.finishedAt - a.finishedAt)
  },

  /** The latest report, or null if there is none (or its file was deleted). */
  async last(): Promise<WorkflowReport | null> {
    const filePath = await localStore.read<string>(LAST_KEY)
    if (!filePath) return null
    try {
      return JSON.parse(await fs.readFile(filePath, 'utf-8')) as WorkflowReport
    } catch {
      return null
    }
  },

  onNew(cb: (report: WorkflowReport) => void): () => void {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }
}
