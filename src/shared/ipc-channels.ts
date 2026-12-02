// Names of IPC channels between the UI (renderer) and core (main process).
// Single source of truth — never hardcode channel strings elsewhere.

export const IPC = {
  workflowStart: 'workflow:start',
  workflowPause: 'workflow:pause',
  workflowResume: 'workflow:resume',
  workflowStop: 'workflow:stop',
  workflowGetStatus: 'workflow:get-status',
  workflowStatusChanged: 'workflow:status-changed', // main → UI event
  logsList: 'logs:list',
  logsNew: 'logs:new', // main → UI event
  cvLoad: 'cv:load',
  cvSave: 'cv:save'
} as const
