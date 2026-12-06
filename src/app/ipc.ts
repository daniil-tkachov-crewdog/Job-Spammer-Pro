// Connects IPC channels to core handlers, and forwards core events (status, new logs) to the UI.
// This is the only place where the Electron layer talks to src/core.
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { IPC } from '../shared/ipc-channels'
import type { AiModelSettings, CandidateDataSettings, CreateAccountInput, CVProfile, DbEntryInput, EmailConnectorInput, EntryDataSettings, FilterStepSettings, FormFieldsSettings, JobSource, PdfCvSettings, PersonalInfo, SearchCriteria, WorkflowTextSetting } from '../shared/types'
import { workflowController } from '../core/workflow/workflowController'
import { logStore } from '../core/logs/logStore'
import { cvStore } from '../core/cv/cvStore'
import { cvLibrary } from '../core/cv/cvLibrary'
import { personalInfoStore } from '../core/account/personalInfoStore'
import { dashboardStore } from '../core/workflow/dashboardStore'
import { aiSettings } from '../core/ai/aiSettings'
import { emailConnector } from '../core/email/emailConnector'
import { workflowSettings } from '../core/workflow/workflowSettings'
import { browserController } from '../core/browser/browserController'
import { reportStore } from '../core/reports/reportStore'
import { sourceDb } from '../core/database/sourceDb'
import { suggestJobTitles } from '../core/ai/jobTitleSuggestions'
import { createAccountSettings } from '../core/account/createAccountSettings'
import { accountStore } from '../core/account/accountStore'

let registered = false

export function registerIpc(win: BrowserWindow): void {
  // Core → UI events
  workflowController.onStatusChange((s) => !win.isDestroyed() && win.webContents.send(IPC.workflowStatusChanged, s))
  logStore.onNew((e) => !win.isDestroyed() && win.webContents.send(IPC.logsNew, logStore.summary(e)))
  logStore.onUpdate((e) => !win.isDestroyed() && win.webContents.send(IPC.logsUpdate, logStore.summary(e)))
  browserController.onActionRequired((m) => !win.isDestroyed() && win.webContents.send(IPC.browserActionRequired, m))
  cvLibrary.onAdded((f) => !win.isDestroyed() && win.webContents.send(IPC.cvLibraryAdded, f))
  cvLibrary.onRemoved((id) => !win.isDestroyed() && win.webContents.send(IPC.cvLibraryRemoved, id))
  aiSettings.onStatusChange((i) => !win.isDestroyed() && win.webContents.send(IPC.aiStatusChanged, i))
  emailConnector.onStatusChange((i) => !win.isDestroyed() && win.webContents.send(IPC.emailStatusChanged, i))
  workflowSettings.onJobSourceChange((s) => !win.isDestroyed() && win.webContents.send(IPC.jobSourceChanged, s))
  reportStore.onNew((r) => !win.isDestroyed() && win.webContents.send(IPC.reportsNew, r))
  sourceDb.onChange((s) => !win.isDestroyed() && win.webContents.send(IPC.dbChanged, s))
  accountStore.onChange((a) => !win.isDestroyed() && win.webContents.send(IPC.accountsChanged, a))

  if (registered) return
  registered = true

  // UI → Core requests
  ipcMain.handle(IPC.workflowStart, (_e, c: SearchCriteria) => workflowController.start(c))
  ipcMain.handle(IPC.workflowPause, () => workflowController.pause())
  ipcMain.handle(IPC.workflowResume, () => workflowController.resume())
  ipcMain.handle(IPC.workflowStop, () => workflowController.stop())
  ipcMain.handle(IPC.workflowEnqueue, (_e, t: string) => workflowController.enqueue(t))
  ipcMain.handle(IPC.workflowGetStatus, () => workflowController.getStatus())
  ipcMain.handle(IPC.logsList, (_e, before?: string) => logStore.page(before))
  ipcMain.handle(IPC.logsDetails, (_e, id: string) => logStore.details(id))
  ipcMain.handle(IPC.cvLoad, () => cvStore.load())
  ipcMain.handle(IPC.cvSave, async (_e, p: CVProfile) => {
    await cvStore.save(p)
    logStore.add('data', 'CV profile saved')
  })
  ipcMain.handle(IPC.cvLibraryList, () => cvLibrary.list())
  ipcMain.handle(IPC.cvLibraryRead, (_e, id: string) => cvLibrary.read(id))
  ipcMain.handle(IPC.personalInfoLoad, () => personalInfoStore.load())
  ipcMain.handle(IPC.personalInfoSave, async (_e, i: PersonalInfo) => {
    await personalInfoStore.save(i)
    logStore.add('data', 'Personal information saved')
  })
  ipcMain.handle(IPC.dashboardLoad, () => dashboardStore.load())
  ipcMain.handle(IPC.dashboardSave, (_e, c: SearchCriteria) => dashboardStore.save(c))
  ipcMain.handle(IPC.entryDataLoad, () => workflowSettings.loadEntryData())
  ipcMain.handle(IPC.entryDataSave, (_e, s: EntryDataSettings) => workflowSettings.saveEntryData(s))
  ipcMain.handle(IPC.candidateDataLoad, () => workflowSettings.loadCandidateData())
  ipcMain.handle(IPC.candidateDataSave, (_e, s: CandidateDataSettings) => workflowSettings.saveCandidateData(s))
  ipcMain.handle(IPC.formFieldsLoad, () => workflowSettings.loadFormFields())
  ipcMain.handle(IPC.formFieldsSave, (_e, s: FormFieldsSettings) => workflowSettings.saveFormFields(s))
  ipcMain.handle(IPC.textSettingLoad, (_e, k: WorkflowTextSetting) => workflowSettings.loadText(k))
  ipcMain.handle(IPC.textSettingSave, (_e, k: WorkflowTextSetting, v: string) => workflowSettings.saveText(k, v))
  ipcMain.handle(IPC.aiOptionsLoad, (_e, k: WorkflowTextSetting) => workflowSettings.loadAiOptions(k))
  ipcMain.handle(IPC.aiOptionsSave, (_e, k: WorkflowTextSetting, o: AiModelSettings) => workflowSettings.saveAiOptions(k, o))
  ipcMain.handle(IPC.pdfCvLoad, () => workflowSettings.loadPdfCv())
  ipcMain.handle(IPC.pdfCvSave, (_e, s: PdfCvSettings) => workflowSettings.savePdfCv(s))
  ipcMain.handle(IPC.filterLoad, () => workflowSettings.loadFilter())
  ipcMain.handle(IPC.filterSave, (_e, s: FilterStepSettings) => workflowSettings.saveFilter(s))
  ipcMain.handle(IPC.jobSourceLoad, () => workflowSettings.loadJobSource())
  ipcMain.handle(IPC.jobSourceSave, (_e, s: JobSource) => workflowSettings.saveJobSource(s))
  ipcMain.handle(IPC.createAccountLoad, () => createAccountSettings.load())
  ipcMain.handle(IPC.createAccountSave, (_e, i: CreateAccountInput) => createAccountSettings.save(i))
  ipcMain.handle(IPC.accountsList, () => accountStore.list())
  ipcMain.handle(IPC.pickFolder, async (e) => {
    const parent = BrowserWindow.fromWebContents(e.sender)
    const opts = { properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[] }
    const r = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? null : r.filePaths[0] ?? null
  })
  ipcMain.handle(IPC.browserActionDone, () => {
    browserController.confirmUserAction()
    logStore.add('system', 'User clicked Done in the Browser tab')
  })
  ipcMain.handle(IPC.reportsLast, () => reportStore.last())
  ipcMain.handle(IPC.reportsList, () => reportStore.list())
  ipcMain.handle(IPC.openExternal, async (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
  })
  ipcMain.handle(IPC.emailGet, () => emailConnector.get())
  ipcMain.handle(IPC.emailSave, (_e, input: EmailConnectorInput) => emailConnector.save(input))
  ipcMain.handle(IPC.emailSync, () => emailConnector.sync())
  ipcMain.handle(IPC.emailDisconnect, () => emailConnector.disconnect())
  ipcMain.handle(IPC.aiGet, () => aiSettings.get())
  ipcMain.handle(IPC.aiSave, (_e, name: string, key: string, model: string, webSearch: boolean) =>
    aiSettings.save(name, key, model, webSearch)
  )
  ipcMain.handle(IPC.aiSuggestTitles, (_e, titles: string[]) => suggestJobTitles(titles))
  ipcMain.handle(IPC.dbState, () => sourceDb.state())
  ipcMain.handle(IPC.dbAdd, (_e, entries: DbEntryInput[]) => sourceDb.add(entries))
  ipcMain.handle(IPC.dbRemove, (_e, ids: string[]) => sourceDb.remove(ids))
  ipcMain.handle(IPC.dbFreeze, (_e, ids: string[], frozen: boolean) => sourceDb.setFrozen(ids, frozen))
  ipcMain.handle(IPC.dbSync, () => sourceDb.sync())
}
