// Start / Pause / Resume / Stop buttons + status badge. Pause and Stop only appear while the workflow runs.
import { Pause, Play, Square } from 'lucide-react'
import Button from '../../components/Button'
import { api, useWorkflowStatus } from '../../hooks/useApi'
import type { SearchCriteria, WorkflowStatus } from '../../../shared/types'

const STATUS_STYLE: Record<WorkflowStatus, { label: string; dot: string }> = {
  idle: { label: 'Idle', dot: 'bg-muted' },
  running: { label: 'Running', dot: 'bg-success animate-pulse' },
  paused: { label: 'Paused', dot: 'bg-warning' }
}

interface Props {
  criteria: SearchCriteria
  canStart: boolean
}

export default function WorkflowControls({ criteria, canStart }: Props) {
  const status = useWorkflowStatus()
  const s = STATUS_STYLE[status]

  return (
    <div className="mt-6 flex items-center justify-between">
      <span className="flex items-center gap-2 text-sm text-muted">
        <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
        {s.label}
      </span>

      <div className="flex gap-3">
        {status === 'idle' && (
          <Button icon={<Play size={16} />} disabled={!canStart} onClick={() => api.workflow.start(criteria)} className="px-8">
            Start
          </Button>
        )}
        {status === 'running' && (
          <Button variant="warning" icon={<Pause size={16} />} onClick={() => api.workflow.pause()}>
            Pause
          </Button>
        )}
        {status === 'paused' && (
          <Button icon={<Play size={16} />} onClick={() => api.workflow.resume()}>
            Resume
          </Button>
        )}
        {status !== 'idle' && (
          <Button variant="danger" icon={<Square size={16} />} onClick={() => api.workflow.stop()}>
            Stop
          </Button>
        )}
      </div>
    </div>
  )
}
