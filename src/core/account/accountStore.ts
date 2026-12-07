// Website accounts created or used by the "Create an account" step (Account → Storage → Accounts).
// One entry per website domain, saved to local storage; the UI is told about every change.
import type { SiteAccount, SiteAccountStatus } from '../../shared/types'
import { localStore } from '../storage/localStore'

const KEY = 'site-accounts'

const listeners = new Set<(accounts: SiteAccount[]) => void>()

const domainOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

async function list(): Promise<SiteAccount[]> {
  const all = (await localStore.read<SiteAccount[]>(KEY)) ?? []
  return all.sort((a, b) => b.lastUsedAt - a.lastUsedAt)
}

export const accountStore = {
  list,

  /** Adds or updates the account of the website at `url`. */
  async record(url: string, email: string, status: SiteAccountStatus): Promise<void> {
    const domain = domainOf(url)
    const now = Date.now()
    const all = await list()
    const prev = all.find((a) => a.domain === domain && a.email === email)
    const next: SiteAccount = { domain, url, email, status, createdAt: prev?.createdAt ?? now, lastUsedAt: now }
    const updated = [next, ...all.filter((a) => a !== prev)]
    await localStore.write(KEY, updated)
    listeners.forEach((l) => l(updated))
  },

  onChange(listener: (accounts: SiteAccount[]) => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}
