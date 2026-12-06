// Chronological log list, persisted to disk. Core modules call `logStore.add()`; the UI receives new entries live.
// Only running tasks are kept in memory: the UI loads the latest page and asks for older pages / full details on request.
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

/** Entries per page sent to the UI. */
const PAGE_SIZE = 100
/** Details longer than this are cut in the list; the full text is loaded when the user opens it. */
const PREVIEW_CHARS = 300

/** Running tasks by id (their latest state may not be on disk yet). Nothing else is kept in memory. */
const running = new Map<string, LogTask>()
const newListeners = new Set<Listener>()
const updateListeners = new Set<Listener>()
let counter = 0
let writeQueue: Promise<void> = Promise.resolve()

const logsDir = (): string => join(app.getPath('userData'), 'logs')

function dayName(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.jsonl`
}

const fileFor = (ts: number): string => join(logsDir(), dayName(ts))
const tsOf = (id: string): number => Number(/^l(\d+)-/.exec(id)?.[1] ?? NaN)

/** One day's entries in the order they were first written; for an updated entry the last line wins. */
async function readDay(file: string): Promise<LogEntry[]> {
  const byId = new Map<string, LogEntry>()
  try {
    const text = await fs.readFile(file, 'utf-8')
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      try {
        const e = JSON.parse(line) as LogEntry
        byId.set(e.id, e)
      } catch {
        // skip corrupted line
      }
    }
  } catch {
    // no file
  }
  return [...byId.values()]
}

/** Light copy for the UI: long details are cut to a preview. */
function summary(e: LogEntry): LogEntry {
  if (!e.details || e.details.length <= PREVIEW_CHARS) return { ...e }
  return { ...e, details: e.details.slice(0, PREVIEW_CHARS), detailsTruncated: true }
}

/** Latest state of an entry read from disk: running tasks from memory; open tasks from a past session are interrupted. */
function current(e: LogEntry): LogEntry {
  const live = running.get(e.id)
  if (live) return live.entry
  if (e.startedAt && !e.endedAt && !e.outcome) return { ...e, outcome: 'interrupted' }
  return e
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
  persist(entry)
  newListeners.forEach((l) => l(entry))
  return entry
}

export const logStore = {
  /** Folder where log files are stored. */
  dir: logsDir,

  /** Nothing to preload: logs are read from disk page by page. */
  init: async (): Promise<void> => undefined,

  /** Light copy of an entry for the UI (long details cut to a preview). */
  summary,

  /**
   * One page of entries for the UI, oldest first, as light copies: the latest ones, or those just before `before` (an entry id).
   * `hasMore` = older entries may exist.
   */
  async page(before?: string): Promise<{ entries: LogEntry[]; hasMore: boolean }> {
    await writeQueue
    let files: string[] = []
    try {
      files = (await fs.readdir(logsDir())).filter((f) => f.endsWith('.jsonl')).sort().reverse()
    } catch {
      return { entries: [], hasMore: false }
    }
    const beforeTs = before ? tsOf(before) : NaN
    const beforeDay = Number.isFinite(beforeTs) ? dayName(beforeTs) : ''
    const out: LogEntry[] = []
    let hasMore = false
    for (const f of files) {
      if (beforeDay && f > beforeDay) continue
      let list = await readDay(join(logsDir(), f))
      if (before && f === beforeDay) {
        const i = list.findIndex((e) => e.id === before)
        if (i >= 0) list = list.slice(0, i)
      }
      const need = PAGE_SIZE - out.length
      if (list.length > need) hasMore = true
      out.unshift(...list.slice(Math.max(0, list.length - need)))
      if (out.length >= PAGE_SIZE) {
        hasMore = hasMore || files.indexOf(f) < files.length - 1
        break
      }
    }
    return { entries: out.map((e) => summary(current(e))), hasMore }
  },

  /** Full details text of one entry ('' if none). */
  async details(id: string): Promise<string> {
    const live = running.get(id)
    if (live) return live.entry.details ?? ''
    await writeQueue
    const ts = tsOf(id)
    if (!Number.isFinite(ts)) return ''
    return (await readDay(fileFor(ts))).find((e) => e.id === id)?.details ?? ''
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
        running.delete(entry.id)
        persist(entry)
        updateListeners.forEach((l) => l({ ...entry }))
      }
    }
    running.set(entry.id, t)
    return t
  },

  /** Ends every still-running task (e.g. when the workflow is stopped). */
  endAll(outcome: TaskOutcome): void {
    ;[...running.values()].forEach((t) => t.end(outcome))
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
