// Connects IPC channels to core handlers, and forwards core events (status, new logs) to the UI.
// This is the only place where the Electron layer talks to src/core.
import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '../shared/ipc-channels'
import type { CVProfile, SearchCriteria } from '../shared/types'
import { workflowController } from '../core/workflow/workflowController'
import { logStore } from '../core/logs/logStore'
import { cvStore } from '../core/cv/cvStore'

let registered = false

export function registerIpc(win: BrowserWindow): void {
  // Core → UI events
  workflowController.onStatusChange((s) => !win.isDestroyed() && win.webContents.send(IPC.workflowStatusChanged, s))
  logStore.onNew((e) => !win.isDestroyed() && win.webContents.send(IPC.logsNew, e))

  if (registered) return
  registered = true

  // UI → Core requests
  ipcMain.handle(IPC.workflowStart, (_e, c: SearchCriteria) => workflowController.start(c))
  ipcMain.handle(IPC.workflowPause, () => workflowController.pause())
  ipcMain.handle(IPC.workflowResume, () => workflowController.resume())
  ipcMain.handle(IPC.workflowStop, () => workflowController.stop())
  ipcMain.handle(IPC.workflowGetStatus, () => workflowController.getStatus())
  ipcMain.handle(IPC.logsList, () => logStore.list())
  ipcMain.handle(IPC.cvLoad, () => cvStore.load())
  ipcMain.handle(IPC.cvSave, (_e, p: CVProfile) => cvStore.save(p))
}
