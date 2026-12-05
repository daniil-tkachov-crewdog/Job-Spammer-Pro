// Electron app entry point: starts the app, opens the main window and registers IPC handlers.
import { app, BrowserWindow } from 'electron'
import { createMainWindow } from './window'
import { registerIpc } from './ipc'
import { logStore } from '../core/logs/logStore'
import { aiSettings } from '../core/ai/aiSettings'
import { emailConnector } from '../core/email/emailConnector'
import { cvLibrary } from '../core/cv/cvLibrary'

app.whenReady().then(() => {
  const win = createMainWindow()
  registerIpc(win)
  void logStore.init().then(() => {
    logStore.add('system', 'App started')
    aiSettings.init()
    emailConnector.init()
    void cvLibrary.purgeExpired().catch(() => undefined)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) registerIpc(createMainWindow())
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
