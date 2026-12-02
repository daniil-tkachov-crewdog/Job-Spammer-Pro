// React hooks over `window.api`: live workflow status and live log list. UI components use these, not IPC.
import { useEffect, useState } from 'react'
import type { LogEntry, WorkflowStatus } from '../../shared/types'

export const api = window.api

export function useWorkflowStatus(): WorkflowStatus {
  const [status, setStatus] = useState<WorkflowStatus>('idle')
  useEffect(() => {
    api.workflow.getStatus().then(setStatus)
    return api.workflow.onStatus(setStatus)
  }, [])
  return status
}

export function useLogs(): LogEntry[] {
  const [logs, setLogs] = useState<LogEntry[]>([])
  useEffect(() => {
    api.logs.list().then(setLogs)
    return api.logs.onNew((e) => setLogs((prev) => [...prev, e]))
  }, [])
  return logs
}
