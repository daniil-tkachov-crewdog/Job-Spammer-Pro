// Creates and configures the main app window (size, preload bridge, embedded <webview> support).
import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import { browserController } from '../core/browser/browserController'

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'Job Spammer Pro',
    backgroundColor: '#0b0f17',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true // needed for the Browser screen
    }
  })

  // The Browser tab's <webview> is driven by core (searches, page reading).
  win.webContents.on('did-attach-webview', (_e, wc) => browserController.attach(wc))

  // In dev electron-vite serves the UI from a local server; in production we load the built file.
  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}
