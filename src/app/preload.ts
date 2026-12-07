// Preload bridge: exposes a small, safe `window.api` to the UI. The UI never touches Electron directly.
import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc-channels'
import type { AiConnectorInfo, Api, DbState, SiteAccount, EmailConnectorInfo, CvFile, JobSource, LogEntry, WorkflowReport, WorkflowStatus } from '../shared/types'

function subscribe<T>(channel: string, cb: (data: T) => void): () => void {
  const listener = (_e: unknown, data: T) => cb(data)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: Api = {
  workflow: {
    start: (criteria) => ipcRenderer.invoke(IPC.workflowStart, criteria),
    pause: () => ipcRenderer.invoke(IPC.workflowPause),
    resume: () => ipcRenderer.invoke(IPC.workflowResume),
    stop: () => ipcRenderer.invoke(IPC.workflowStop),
    enqueue: (jobTitle) => ipcRenderer.invoke(IPC.workflowEnqueue, jobTitle),
    getStatus: () => ipcRenderer.invoke(IPC.workflowGetStatus),
    onStatus: (cb) => subscribe<WorkflowStatus>(IPC.workflowStatusChanged, cb)
  },
  logs: {
    list: (before) => ipcRenderer.invoke(IPC.logsList, before),
    details: (id) => ipcRenderer.invoke(IPC.logsDetails, id),
    onNew: (cb) => subscribe<LogEntry>(IPC.logsNew, cb),
    onUpdate: (cb) => subscribe<LogEntry>(IPC.logsUpdate, cb)
  },
  cv: {
    load: () => ipcRenderer.invoke(IPC.cvLoad),
    save: (profile) => ipcRenderer.invoke(IPC.cvSave, profile)
  },
  cvLibrary: {
    list: () => ipcRenderer.invoke(IPC.cvLibraryList),
    read: (id) => ipcRenderer.invoke(IPC.cvLibraryRead, id),
    onAdded: (cb) => subscribe<CvFile>(IPC.cvLibraryAdded, cb),
    onRemoved: (cb) => subscribe<string>(IPC.cvLibraryRemoved, cb)
  },
  personalInfo: {
    load: () => ipcRenderer.invoke(IPC.personalInfoLoad),
    save: (info) => ipcRenderer.invoke(IPC.personalInfoSave, info)
  },
  dashboard: {
    load: () => ipcRenderer.invoke(IPC.dashboardLoad),
    save: (criteria) => ipcRenderer.invoke(IPC.dashboardSave, criteria)
  },
  workflowSettings: {
    loadEntryData: () => ipcRenderer.invoke(IPC.entryDataLoad),
    saveEntryData: (settings) => ipcRenderer.invoke(IPC.entryDataSave, settings),
    loadCandidateData: () => ipcRenderer.invoke(IPC.candidateDataLoad),
    saveCandidateData: (settings) => ipcRenderer.invoke(IPC.candidateDataSave, settings),
    loadFormFields: () => ipcRenderer.invoke(IPC.formFieldsLoad),
    saveFormFields: (settings) => ipcRenderer.invoke(IPC.formFieldsSave, settings),
    loadText: (key) => ipcRenderer.invoke(IPC.textSettingLoad, key),
    saveText: (key, value) => ipcRenderer.invoke(IPC.textSettingSave, key, value),
    loadAiOptions: (key) => ipcRenderer.invoke(IPC.aiOptionsLoad, key),
    saveAiOptions: (key, options) => ipcRenderer.invoke(IPC.aiOptionsSave, key, options),
    loadPdfCv: () => ipcRenderer.invoke(IPC.pdfCvLoad),
    savePdfCv: (settings) => ipcRenderer.invoke(IPC.pdfCvSave, settings),
    loadFilter: () => ipcRenderer.invoke(IPC.filterLoad),
    saveFilter: (settings) => ipcRenderer.invoke(IPC.filterSave, settings),
    loadJobSource: () => ipcRenderer.invoke(IPC.jobSourceLoad),
    saveJobSource: (source) => ipcRenderer.invoke(IPC.jobSourceSave, source),
    onJobSource: (cb) => subscribe<JobSource>(IPC.jobSourceChanged, cb),
    pickFolder: () => ipcRenderer.invoke(IPC.pickFolder),
    loadCreateAccount: () => ipcRenderer.invoke(IPC.createAccountLoad),
    saveCreateAccount: (input) => ipcRenderer.invoke(IPC.createAccountSave, input)
  },
  browser: {
    onActionRequired: (cb) => subscribe<string | null>(IPC.browserActionRequired, cb),
    confirmAction: () => ipcRenderer.invoke(IPC.browserActionDone)
  },
  ai: {
    get: () => ipcRenderer.invoke(IPC.aiGet),
    save: (keyName, apiKey, model, webSearch) => ipcRenderer.invoke(IPC.aiSave, keyName, apiKey, model, webSearch),
    onStatus: (cb) => subscribe<AiConnectorInfo>(IPC.aiStatusChanged, cb),
    suggestJobTitles: (titles) => ipcRenderer.invoke(IPC.aiSuggestTitles, titles)
  },
  reports: {
    last: () => ipcRenderer.invoke(IPC.reportsLast),
    list: () => ipcRenderer.invoke(IPC.reportsList),
    onNew: (cb) => subscribe<WorkflowReport>(IPC.reportsNew, cb),
    openUrl: (url) => ipcRenderer.invoke(IPC.openExternal, url)
  },
  email: {
    get: () => ipcRenderer.invoke(IPC.emailGet),
    save: (input) => ipcRenderer.invoke(IPC.emailSave, input),
    sync: () => ipcRenderer.invoke(IPC.emailSync),
    disconnect: () => ipcRenderer.invoke(IPC.emailDisconnect),
    onStatus: (cb) => subscribe<EmailConnectorInfo>(IPC.emailStatusChanged, cb)
  },
  accounts: {
    list: () => ipcRenderer.invoke(IPC.accountsList),
    onChange: (cb) => subscribe<SiteAccount[]>(IPC.accountsChanged, cb)
  },
  database: {
    state: () => ipcRenderer.invoke(IPC.dbState),
    add: (entries) => ipcRenderer.invoke(IPC.dbAdd, entries),
    remove: (ids) => ipcRenderer.invoke(IPC.dbRemove, ids),
    setFrozen: (ids, frozen) => ipcRenderer.invoke(IPC.dbFreeze, ids, frozen),
    sync: () => ipcRenderer.invoke(IPC.dbSync),
    onChange: (cb) => subscribe<DbState>(IPC.dbChanged, cb)
  }
}

contextBridge.exposeInMainWorld('api', api)
