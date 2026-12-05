// List of generated CV PDFs (Account → Storage). CV generation calls `add` right after each PDF is saved,
// so the Storage screen updates straight away. The PDF files live in the folder chosen in the
// "Generate PDF customised CV" step settings (default: <userData>/cvs = "Job Spammer Storage").
// "Keep CVs for": `purgeExpired` deletes CVs older than the chosen period (run at app start and before each
// workflow); "Delete after application" deletes a CV once its application is submitted (`removeAfterApplication`).
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { CvFile, CvRetention } from '../../shared/types'
import { localStore } from '../storage/localStore'
import { logStore } from '../logs/logStore'
import { workflowSettings } from '../workflow/workflowSettings'

const KEY = 'cv-library'
const DAY_MS = 24 * 60 * 60 * 1000
/** Age limit of each "Keep CVs for" option; null = no age limit. */
const MAX_AGE_MS: Record<CvRetention, number | null> = {
  'after-application': null,
  '7d': 7 * DAY_MS,
  '14d': 14 * DAY_MS,
  '30d': 30 * DAY_MS,
  '3m': 91 * DAY_MS,
  '6m': 182 * DAY_MS
}

const addedListeners = new Set<(file: CvFile) => void>()
const removedListeners = new Set<(id: string) => void>()

async function load(): Promise<CvFile[]> {
  return (await localStore.read<CvFile[]>(KEY)) ?? []
}

/** Deletes the given CVs (files + list entries) and notifies the UI. */
async function removeMany(files: CvFile[]): Promise<void> {
  if (!files.length) return
  const ids = new Set(files.map((f) => f.id))
  await localStore.write(KEY, (await load()).filter((f) => !ids.has(f.id)))
  for (const f of files) {
    await fs.rm(f.filePath, { force: true }).catch(() => undefined)
    removedListeners.forEach((l) => l(f.id))
  }
}

export const cvLibrary = {
  /** All saved CVs, newest first. */
  async list(): Promise<CvFile[]> {
    return (await load()).sort((a, b) => b.createdAt - a.createdAt)
  },

  /** Folder where new CV PDFs are saved, from the Generate PDF CV step settings. */
  async storageDir(): Promise<string> {
    const s = await workflowSettings.loadPdfCv()
    const dir = s.storage === 'custom' && s.folder ? s.folder : join(app.getPath('userData'), 'cvs')
    await fs.mkdir(dir, { recursive: true })
    return dir
  },

  /** Registers a CV PDF that was just saved and notifies the UI. An older entry for the same file is replaced. */
  async add(entry: Omit<CvFile, 'id' | 'createdAt'> & { createdAt?: number }): Promise<CvFile> {
    const file: CvFile = { ...entry, id: randomUUID(), createdAt: entry.createdAt ?? Date.now() }
    const all = await load()
    const replaced = all.filter((f) => f.filePath === file.filePath)
    await localStore.write(KEY, [...all.filter((f) => f.filePath !== file.filePath), file])
    replaced.forEach((f) => removedListeners.forEach((l) => l(f.id)))
    addedListeners.forEach((l) => l(file))
    return file
  },

  /** PDF bytes for the in-app viewer. */
  async read(id: string): Promise<Uint8Array> {
    const file = (await load()).find((f) => f.id === id)
    if (!file) throw new Error('CV not found')
    return fs.readFile(file.filePath)
  },

  /** Deletes CVs older than the "Keep CVs for" setting. Returns how many were deleted. */
  async purgeExpired(): Promise<number> {
    const maxAge = MAX_AGE_MS[(await workflowSettings.loadPdfCv()).retention]
    if (maxAge === null) return 0
    const now = Date.now()
    const expired = (await load()).filter((f) => now - f.createdAt > maxAge)
    await removeMany(expired)
    if (expired.length) logStore.add('cv', `Deleted ${expired.length} expired CV${expired.length === 1 ? '' : 's'} (Keep CVs for)`, expired.map((f) => f.filePath).join('\n'))
    return expired.length
  },

  /** "Delete after application": deletes the CV at `filePath` if that option is chosen. Returns true if deleted. */
  async removeAfterApplication(filePath: string): Promise<boolean> {
    if ((await workflowSettings.loadPdfCv()).retention !== 'after-application') return false
    const files = (await load()).filter((f) => f.filePath === filePath)
    await removeMany(files)
    await fs.rm(filePath, { force: true }).catch(() => undefined)
    logStore.add('cv', 'CV deleted after application (Keep CVs for)', filePath)
    return true
  },

  onAdded(cb: (file: CvFile) => void): () => void {
    addedListeners.add(cb)
    return () => addedListeners.delete(cb)
  },

  onRemoved(cb: (id: string) => void): () => void {
    removedListeners.add(cb)
    return () => removedListeners.delete(cb)
  }
}
