// Start / pause / resume / stop state machine for the job-search workflow.
// STUB: only changes status and writes logs. Real steps (search → match → apply) will be orchestrated here.
import type { SearchCriteria, WorkflowStatus } from '../../shared/types'
import { logStore } from '../logs/logStore'

type Listener = (status: WorkflowStatus) => void

let status: WorkflowStatus = 'idle'
const listeners = new Set<Listener>()

function setStatus(next: WorkflowStatus): WorkflowStatus {
  status = next
  listeners.forEach((l) => l(status))
  return status
}

export const workflowController = {
  getStatus: (): WorkflowStatus => status,

  start(criteria: SearchCriteria): WorkflowStatus {
    if (status !== 'idle') return status
    logStore.add('system', `Workflow started: "${criteria.jobTitle}" in ${criteria.location}`, JSON.stringify(criteria))
    return setStatus('running')
  },

  pause(): WorkflowStatus {
    if (status !== 'running') return status
    logStore.add('system', 'Workflow paused')
    return setStatus('paused')
  },

  resume(): WorkflowStatus {
    if (status !== 'paused') return status
    logStore.add('system', 'Workflow resumed')
    return setStatus('running')
  },

  stop(): WorkflowStatus {
    if (status === 'idle') return status
    logStore.add('system', 'Workflow stopped')
    return setStatus('idle')
  },

  onStatusChange(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
