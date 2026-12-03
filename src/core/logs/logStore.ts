// Chronological log list, persisted to disk. Core modules call `logStore.add()`; the UI receives new entries live.
// Timed tasks: `logStore.task()` adds an entry with a start time; `end()` stamps the end time (UI shows the duration).
// Files: <userData>/logs/YYYY-MM-DD.jsonl — one JSON entry per line, one file per day. An updated entry is appended
// again with the same id; the last line for an id wins when loading.
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { LogEntry, LogType, TaskOutcome } from '../../shared/types'

type Listener = (entry: LogEntry) => void

export interface LogTask {
  entry: LogEntry
  /** Stamps the end time. Optional new message/details replace the current ones. No-op if already ended. */
  end(outcome?: TaskOutcome, update?: { message?: string; details?: string }): void
}

const entries: LogEntry[] = []
const newListeners = new Set<Listener>()
const updateListeners = new Set<Listener>()
const running = new Set<LogTask>()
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
      const fromDisk = new Map<string, LogEntry>()
      try {
        const files = (await fs.readdir(logsDir())).filter((f) => f.endsWith('.jsonl')).sort()
        for (const f of files) {
          const text = await fs.readFile(join(logsDir(), f), 'utf-8')
          for (const line of text.split('\n')) {
            if (!line.trim()) continue
            try {
              const e = JSON.parse(line) as LogEntry
              fromDisk.set(e.id, e)
            } catch {
              // skip corrupted line
            }
          }
        }
      } catch {
        // no logs folder yet
      }
      const old = [...fromDisk.values()]
      // Tasks still open from a previous app session can never finish.
      for (const e of old) if (e.startedAt && !e.endedAt) e.outcome = 'interrupted'
      entries.unshift(...old)
    })()
  }
  return loaded
}

function persist(entry: LogEntry): void {
  const line = JSON.stringify(entry) + '\n'
  writeQueue = writeQueue
    .then(async () => {
      await fs.mkdir(logsDir(), { recursive: true })
      await fs.appendFile(fileFor(entry.timestamp), line, 'utf-8')
    })
    .catch((err) => console.error('logStore: failed to write log', err))
}

function create(type: LogType, message: string, details?: string, timed = false): LogEntry {
  const now = Date.now()
  const entry: LogEntry = { id: `l${now}-${counter++}`, timestamp: now, type, message, details }
  if (timed) entry.startedAt = now
  entries.push(entry)
  persist(entry)
  newListeners.forEach((l) => l(entry))
  return entry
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
    return create(type, message, details)
  },

  /** Adds a timed entry; the UI counts its duration live until `end()` is called. */
  task(type: LogType, message: string, details?: string): LogTask {
    const entry = create(type, message, details, true)
    const t: LogTask = {
      entry,
      end(outcome = 'done', update) {
        if (entry.endedAt) return
        entry.endedAt = Date.now()
        entry.outcome = outcome
        if (update?.message !== undefined) entry.message = update.message
        if (update?.details !== undefined) entry.details = update.details
        running.delete(t)
        persist(entry)
        updateListeners.forEach((l) => l({ ...entry }))
      }
    }
    running.add(t)
    return t
  },

  /** Ends every still-running task (e.g. when the workflow is stopped). */
  endAll(outcome: TaskOutcome): void {
    ;[...running].forEach((t) => t.end(outcome))
  },

  onNew(listener: Listener): () => void {
    newListeners.add(listener)
    return () => newListeners.delete(listener)
  },

  onUpdate(listener: Listener): () => void {
    updateListeners.add(listener)
    return () => updateListeners.delete(listener)
  }
}
