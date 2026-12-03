// React hooks over `window.api`: live workflow status and live log list. UI components use these, not IPC.
import { useEffect, useState } from 'react'
import type { AiConnectorInfo, LogEntry, WorkflowStatus } from '../../shared/types'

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

export function useAiConnector(): [AiConnectorInfo | null, (info: AiConnectorInfo) => void] {
  const [info, setInfo] = useState<AiConnectorInfo | null>(null)
  useEffect(() => {
    api.ai.get().then(setInfo)
    return api.ai.onStatus(setInfo)
  }, [])
  return [info, setInfo]
}
