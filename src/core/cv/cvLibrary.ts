// List of generated CV PDFs (Account → Storage). CV generation calls `add` right after each PDF is saved,
// so the Storage screen updates straight away. The PDF files live in the folder chosen in the
// "Generate PDF customised CV" step settings (default: <userData>/cvs = "Job Spammer Storage").
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { CvFile } from '../../shared/types'
import { localStore } from '../storage/localStore'
import { workflowSettings } from '../workflow/workflowSettings'

const KEY = 'cv-library'
const listeners = new Set<(file: CvFile) => void>()

async function load(): Promise<CvFile[]> {
  return (await localStore.read<CvFile[]>(KEY)) ?? []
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

  /** Registers a CV PDF that was just saved and notifies the UI. */
  async add(entry: Omit<CvFile, 'id' | 'createdAt'> & { createdAt?: number }): Promise<CvFile> {
    const file: CvFile = { ...entry, id: randomUUID(), createdAt: entry.createdAt ?? Date.now() }
    await localStore.write(KEY, [...(await load()), file])
    listeners.forEach((l) => l(file))
    return file
  },

  /** PDF bytes for the in-app viewer. */
  async read(id: string): Promise<Uint8Array> {
    const file = (await load()).find((f) => f.id === id)
    if (!file) throw new Error('CV not found')
    return fs.readFile(file.filePath)
  },

  onAdded(cb: (file: CvFile) => void): () => void {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }
}
