// Names of IPC channels between the UI (renderer) and core (main process).
// Single source of truth — never hardcode channel strings elsewhere.

export const IPC = {
  workflowStart: 'workflow:start',
  workflowPause: 'workflow:pause',
  workflowResume: 'workflow:resume',
  workflowStop: 'workflow:stop',
  workflowEnqueue: 'workflow:enqueue',
  workflowGetStatus: 'workflow:get-status',
  workflowStatusChanged: 'workflow:status-changed', // main → UI event
  logsList: 'logs:list',
  logsDetails: 'logs:details',
  aiOptionsLoad: 'workflow-settings:ai-options-load',
  aiOptionsSave: 'workflow-settings:ai-options-save',
  logsNew: 'logs:new', // main → UI event
  logsUpdate: 'logs:update', // main → UI event
  cvLoad: 'cv:load',
  cvSave: 'cv:save',
  cvLibraryList: 'cv-library:list',
  cvLibraryRead: 'cv-library:read',
  cvLibraryAdded: 'cv-library:added', // main → UI event
  cvLibraryRemoved: 'cv-library:removed', // main → UI event
  personalInfoLoad: 'personal-info:load',
  personalInfoSave: 'personal-info:save',
  dashboardLoad: 'dashboard:load',
  dashboardSave: 'dashboard:save',
  entryDataLoad: 'workflow-settings:entry-data:load',
  entryDataSave: 'workflow-settings:entry-data:save',
  candidateDataLoad: 'workflow-settings:candidate-data:load',
  candidateDataSave: 'workflow-settings:candidate-data:save',
  formFieldsLoad: 'workflow-settings:form-fields:load',
  formFieldsSave: 'workflow-settings:form-fields:save',
  textSettingLoad: 'workflow-settings:text:load',
  textSettingSave: 'workflow-settings:text:save',
  pdfCvLoad: 'workflow-settings:pdf-cv:load',
  pdfCvSave: 'workflow-settings:pdf-cv:save',
  filterLoad: 'workflow-settings:filter:load',
  filterSave: 'workflow-settings:filter:save',
  jobSourceLoad: 'workflow-settings:job-source:load',
  jobSourceSave: 'workflow-settings:job-source:save',
  jobSourceChanged: 'workflow-settings:job-source:changed', // main → UI event
  createAccountLoad: 'workflow-settings:create-account:load',
  createAccountSave: 'workflow-settings:create-account:save',
  accountsList: 'accounts:list',
  accountsChanged: 'accounts:changed', // main → UI event
  pickFolder: 'dialog:pick-folder',
  browserActionRequired: 'browser:action-required', // main → UI event
  browserActionDone: 'browser:action-done',
  aiGet: 'ai:get',
  aiSave: 'ai:save',
  aiStatusChanged: 'ai:status-changed', // main → UI event
  aiSuggestTitles: 'ai:suggest-titles',
  reportsLast: 'reports:last',
  reportsList: 'reports:list',
  reportsNew: 'reports:new', // main → UI event
  openExternal: 'shell:open-external',
  emailGet: 'email:get',
  emailSave: 'email:save',
  emailSync: 'email:sync',
  emailDisconnect: 'email:disconnect',
  emailStatusChanged: 'email:status-changed', // main → UI event
  dbState: 'database:state',
  dbAdd: 'database:add',
  dbRemove: 'database:remove',
  dbFreeze: 'database:freeze',
  dbSync: 'database:sync',
  dbChanged: 'database:changed' // main → UI event
} as const
