// "Create an account" step settings (Settings → Workflow → Application Process → Create an account):
// on/off, the fixed password used for every new website account, and how long to wait for the verification email.
// The password is stored encrypted with Electron safeStorage and never leaves the main process (nor goes to the AI).
import { safeStorage } from 'electron'
import type { CreateAccountInput, CreateAccountSettings } from '../../shared/types'
import { localStore } from '../storage/localStore'
import { logStore } from '../logs/logStore'

const KEY = 'workflow-create-account'

interface Stored {
  enabled: boolean
  codeWaitSec: number
  /** base64 of the safeStorage-encrypted password (or of the plain one if encryption is unavailable). */
  password: string
  encrypted: boolean
}

const DEFAULT: Stored = { enabled: true, codeWaitSec: 120, password: '', encrypted: false }

async function stored(): Promise<Stored> {
  return { ...DEFAULT, ...(await localStore.read<Partial<Stored>>(KEY)) }
}

const info = (s: Stored): CreateAccountSettings => ({ enabled: s.enabled, hasPassword: !!s.password, codeWaitSec: s.codeWaitSec })

export const createAccountSettings = {
  async load(): Promise<CreateAccountSettings> {
    return info(await stored())
  },

  async save(input: CreateAccountInput): Promise<CreateAccountSettings> {
    const prev = await stored()
    const pass = input.password
    const next: Stored = {
      enabled: input.enabled,
      codeWaitSec: Math.min(900, Math.max(30, Math.round(input.codeWaitSec) || DEFAULT.codeWaitSec)),
      password: prev.password,
      encrypted: prev.encrypted
    }
    if (pass) {
      next.encrypted = safeStorage.isEncryptionAvailable()
      next.password = (next.encrypted ? safeStorage.encryptString(pass) : Buffer.from(pass, 'utf-8')).toString('base64')
    }
    await localStore.write(KEY, next)
    logStore.add(
      'system',
      'Workflow settings saved: Create an account',
      `Enabled: ${next.enabled ? 'yes' : 'no'}; wait for verification email: ${next.codeWaitSec}s; ${pass ? 'new password stored' : 'password unchanged'}`
    )
    return info(next)
  },

  /** The fixed account password, or '' if none is saved. Main process only. */
  async password(): Promise<string> {
    const s = await stored()
    if (!s.password) return ''
    const buf = Buffer.from(s.password, 'base64')
    return s.encrypted ? safeStorage.decryptString(buf) : buf.toString('utf-8')
  }
}
