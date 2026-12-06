// React hooks over `window.api`: live workflow status and live log list. UI components use these, not IPC.
import { useEffect, useState } from 'react'
import type { AiConnectorInfo, EmailConnectorInfo, JobSource, LogEntry, WorkflowStatus } from '../../shared/types'

export const api = window.api

export function useWorkflowStatus(): WorkflowStatus {
  const [status, setStatus] = useState<WorkflowStatus>('idle')
  useEffect(() => {
    api.workflow.getStatus().then(setStatus)
    return api.workflow.onStatus(setStatus)
  }, [])
  return status
}

/** Live "Where to look" setting (Settings → Workflow): companies or agencies. */
export function useJobSource(): [JobSource, (source: JobSource) => void] {
  const [source, setSource] = useState<JobSource>('companies')
  useEffect(() => {
    api.workflowSettings.loadJobSource().then(setSource)
    return api.workflowSettings.onJobSource(setSource)
  }, [])
  return [source, (s) => void api.workflowSettings.saveJobSource(s)]
}

export function useLogs(): LogEntry[] {
  const [logs, setLogs] = useState<LogEntry[]>([])
  useEffect(() => {
    api.logs.list().then(setLogs)
    const offNew = api.logs.onNew((e) => setLogs((prev) => [...prev, e]))
    const offUpdate = api.logs.onUpdate((e) => setLogs((prev) => prev.map((l) => (l.id === e.id ? e : l))))
    return () => {
      offNew()
      offUpdate()
    }
  }, [])
  return logs
}

export function useEmailConnector(): [EmailConnectorInfo | null, (info: EmailConnectorInfo) => void] {
  const [info, setInfo] = useState<EmailConnectorInfo | null>(null)
  useEffect(() => {
    api.email.get().then(setInfo)
    return api.email.onStatus(setInfo)
  }, [])
  return [info, setInfo]
}

export function useAiConnector():[AiConnectorInfo | null, (info: AiConnectorInfo) => void] {
  const [info, setInfo] = useState<AiConnectorInfo | null>(null)
  useEffect(() => {
    api.ai.get().then(setInfo)
    return api.ai.onStatus(setInfo)
  }, [])
  return [info, setInfo]
}
