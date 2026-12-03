// Chronological log list, persisted to disk. Core modules call `logStore.add()`; the UI receives new entries live.
// Files: <userData>/logs/YYYY-MM-DD.jsonl — one JSON entry per line, one file per day.
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { LogEntry, LogType } from '../../shared/types'

type Listener = (entry: LogEntry) => void

const entries: LogEntry[] = []
const listeners = new Set<Listener>()
let counter = 0
let loaded: Promise<void> | null = null
let writeQueue: Promise<void> = Promise.resolve()

const logsDir = (): string => join(app.getPath('userData'), 'logs')

function fileFor(ts: number): string {
  const d = new Date(ts)
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return join(logsDir(), `${day}.jsonl`)
}

/** Loads all saved log files once (oldest first). Entries added before loading finishes are kept after them. */
function load(): Promise<void> {
  if (!loaded) {
    loaded = (async () => {
      const fromDisk: LogEntry[] = []
      try {
        const files = (await fs.readdir(logsDir())).filter((f) => f.endsWith('.jsonl')).sort()
        for (const f of files) {
          const text = await fs.readFile(join(logsDir(), f), 'utf-8')
          for (const line of text.split('\n')) {
            if (!line.trim()) continue
            try {
              fromDisk.push(JSON.parse(line) as LogEntry)
            } catch {
              // skip corrupted line
            }
          }
        }
      } catch {
        // no logs folder yet
      }
      entries.unshift(...fromDisk)
    })()
  }
  return loaded
}

function persist(entry: LogEntry): void {
  writeQueue = writeQueue
    .then(async () => {
      await fs.mkdir(logsDir(), { recursive: true })
      await fs.appendFile(fileFor(entry.timestamp), JSON.stringify(entry) + '\n', 'utf-8')
    })
    .catch((err) => console.error('logStore: failed to write log', err))
}

export const logStore = {
  /** Folder where log files are stored. */
  dir: logsDir,

  init: load,

  async list(): Promise<LogEntry[]> {
    await load()
    return entries
  },

  add(type: LogType, message: string, details?: string): LogEntry {
    const entry: LogEntry = { id: `l${Date.now()}-${counter++}`, timestamp: Date.now(), type, message, details }
    entries.push(entry)
    persist(entry)
    listeners.forEach((l) => l(entry))
    return entry
  },

  onNew(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
