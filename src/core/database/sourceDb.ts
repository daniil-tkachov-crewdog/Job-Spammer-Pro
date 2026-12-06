// Database tab: hand-picked company / agency / job board websites and the links scraped from their career pages.
// Saved to local storage; each entry keeps its own batch of links. Scraping runs one site at a time.
import { randomUUID } from 'node:crypto'
import { localStore } from '../storage/localStore'
import { logStore } from '../logs/logStore'
import type { DbEntry, DbEntryInput, DbState } from '../../shared/types'
import { scrapeCareerPage } from './careerScraper'

const KEY = 'source-db'

type Listener = (state: DbState) => void
const listeners = new Set<Listener>()
const syncing = new Set<string>()
/** Writes and scrapes run one after another so saves never overwrite each other. */
let queue: Promise<unknown> = Promise.resolve()

const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = queue.then(fn)
  queue = p.catch(() => undefined)
  return p
}

const read = async (): Promise<DbEntry[]> => (await localStore.read<DbEntry[]>(KEY)) ?? []

async function emit(): Promise<void> {
  const state = await sourceDb.state()
  listeners.forEach((l) => l(state))
}

async function update(fn: (entries: DbEntry[]) => DbEntry[]): Promise<void> {
  await localStore.write(KEY, fn(await read()))
  await emit()
}

/** Scrapes the given entries one by one (in the background), saving each one's links as soon as they are found. */
function scrape(ids: string[]): void {
  ids.forEach((id) => syncing.add(id))
  void emit()
  for (const id of ids) {
    void enqueue(async () => {
      const entry = (await read()).find((e) => e.id === id)
      if (!entry) return
      let links: string[] | null = null
      let error: string | undefined
      try {
        const r = await scrapeCareerPage(entry.careersUrl, entry.domain)
        links = r.links
        logStore.add(
          'data',
          `Database: ${links.length} unique links found — ${entry.name}`,
          `${entry.careersUrl}\n${r.pages} pages read (up to 3 levels deep), ${r.browserPages} in the browser, ${r.failedPages} failed`
        )
      } catch (err) {
        error = err instanceof Error ? err.message : String(err)
        logStore.add('data', `Database: could not read ${entry.careersUrl} (${error})`)
      }
      syncing.delete(id)
      await update((all) =>
        all.map((e) => (e.id === id ? { ...e, jobs: links ?? e.jobs, lastSyncedAt: Date.now(), lastError: error } : e))
      )
    }).finally(() => {
      if (syncing.delete(id)) void emit()
    })
  }
}

export const sourceDb = {
  async state(): Promise<DbState> {
    return { entries: await read(), syncing: [...syncing] }
  },

  /** Saves new entries, then scrapes their career pages in the background. */
  async add(inputs: DbEntryInput[]): Promise<void> {
    const now = Date.now()
    const added: DbEntry[] = inputs.map((i) => ({
      id: randomUUID(),
      type: i.type,
      name: i.name.trim(),
      domain: i.domain.trim(),
      careersUrl: i.careersUrl.trim(),
      jobs: [],
      frozen: false,
      addedAt: now,
      lastSyncedAt: null
    }))
    await enqueue(() => update((all) => [...all, ...added]))
    logStore.add('data', `Database: added ${added.length} ${added.length === 1 ? 'website' : 'websites'}`)
    scrape(added.map((e) => e.id))
  },

  async remove(ids: string[]): Promise<void> {
    const set = new Set(ids)
    await enqueue(() => update((all) => all.filter((e) => !set.has(e.id))))
  },

  async setFrozen(ids: string[], frozen: boolean): Promise<void> {
    const set = new Set(ids)
    await enqueue(() => update((all) => all.map((e) => (set.has(e.id) ? { ...e, frozen } : e))))
  },

  /** Re-scrapes every entry that is not frozen and not already being scraped. */
  async sync(): Promise<void> {
    const ids = (await read()).filter((e) => !e.frozen && !syncing.has(e.id)).map((e) => e.id)
    scrape(ids)
  },

  onChange(l: Listener): () => void {
    listeners.add(l)
    return () => listeners.delete(l)
  }
}
