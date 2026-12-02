// In-memory chronological log list. Core modules call `logStore.add()`; the UI receives new entries live.
import type { LogEntry, LogType } from '../../shared/types'
import { MOCK_LOGS } from './mockLogs'

type Listener = (entry: LogEntry) => void

const entries: LogEntry[] = [...MOCK_LOGS]
const listeners = new Set<Listener>()
let counter = 0

export const logStore = {
  list(): LogEntry[] {
    return entries
  },

  add(type: LogType, message: string, details?: string): LogEntry {
    const entry: LogEntry = { id: `l${Date.now()}-${counter++}`, timestamp: Date.now(), type, message, details }
    entries.push(entry)
    listeners.forEach((l) => l(entry))
    return entry
  },

  onNew(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
