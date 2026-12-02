// Generic JSON file storage in the app's user-data folder (e.g. %APPDATA%/Job Spammer Pro).
// Used by other core modules to persist settings, CV profile, etc.
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'

function filePath(key: string): string {
  return join(app.getPath('userData'), `${key}.json`)
}

export const localStore = {
  async read<T>(key: string): Promise<T | null> {
    try {
      return JSON.parse(await fs.readFile(filePath(key), 'utf-8')) as T
    } catch {
      return null
    }
  },

  async write<T>(key: string, data: T): Promise<void> {
    await fs.mkdir(app.getPath('userData'), { recursive: true })
    await fs.writeFile(filePath(key), JSON.stringify(data, null, 2), 'utf-8')
  }
}
