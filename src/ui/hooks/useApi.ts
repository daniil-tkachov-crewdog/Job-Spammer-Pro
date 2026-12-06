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

/** Older entries go in front of the current ones, skipping any already there. */
const prepend = (older: LogEntry[], current: LogEntry[]): LogEntry[] => {
  const ids = new Set(current.map((l) => l.id))
  return [...older.filter((l) => !ids.has(l.id)), ...current]
}

/** Live log list (oldest first): the latest page, plus older pages loaded with `loadMore`. */
export function useLogs(): { logs: LogEntry[]; hasMore: boolean; loadingMore: boolean; loadMore: () => void } {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  useEffect(() => {
    api.logs.list().then((p) => {
      setLogs((prev) => prepend(p.entries, prev))
      setHasMore(p.hasMore)
    })
    const offNew = api.logs.onNew((e) => setLogs((prev) => (prev.some((l) => l.id === e.id) ? prev : [...prev, e])))
    const offUpdate = api.logs.onUpdate((e) => setLogs((prev) => prev.map((l) => (l.id === e.id ? e : l))))
    return () => {
      offNew()
      offUpdate()
    }
  }, [])
  const loadMore = () => {
    if (loadingMore || !logs.length) return
    setLoadingMore(true)
    api.logs
      .list(logs[0].id)
      .then((p) => {
        setLogs((prev) => prepend(p.entries, prev))
        setHasMore(p.hasMore)
      })
      .finally(() => setLoadingMore(false))
  }
  return { logs, hasMore, loadingMore, loadMore }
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
