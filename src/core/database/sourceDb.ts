// Database tab: hand-picked company / agency / job board websites and the links scraped from their career pages.
// Saved to local storage; each entry keeps its own batch of links. Scraping runs a few sites at a time.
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

/** Websites scraped at the same time. */
const PARALLEL_SCRAPES = 3
/** Ids waiting for a free scraper slot. */
const waiting: string[] = []
const active = new Set<string>()

async function scrapeOne(id: string): Promise<void> {
  const entry = (await read()).find((e) => e.id === id)
  if (!entry) return
  let links: string[] | null = null
  let error: string | undefined
  logStore.add('data', `Database: scraping ${entry.name}`, entry.careersUrl)
  try {
    const r = await scrapeCareerPage(entry.careersUrl, entry.domain)
    links = r.links
    logStore.add(
      'data',
      `Database: ${links.length} unique links found — ${entry.name}`,
      `${entry.careersUrl}\n${r.pages} pages read (up to 3 levels deep), ${r.browserPages} in the browser, ${r.failedPages} failed` +
        (r.timedOut ? '\nTime limit reached: stopped early, links found so far kept' : '')
    )
  } catch (err) {
    error = err instanceof Error ? err.message : String(err)
    logStore.add('data', `Database: could not read ${entry.careersUrl} (${error})`)
  }
  await enqueue(() =>
    update((all) => all.map((e) => (e.id === id ? { ...e, jobs: links ?? e.jobs, lastSyncedAt: Date.now(), lastError: error } : e)))
  )
}

/** Starts waiting scrapes while there is a free slot. */
function pump(): void {
  while (active.size < PARALLEL_SCRAPES && waiting.length) {
    const id = waiting.shift()!
    active.add(id)
    void emit()
    void scrapeOne(id)
      .catch(() => undefined)
      .finally(() => {
        active.delete(id)
        syncing.delete(id)
        void emit()
        pump()
      })
  }
}

/** Queues the entries for scraping (in the background, a few at a time); each one's links are saved as soon as found. */
function scrape(ids: string[]): void {
  for (const id of ids) {
    if (syncing.has(id)) continue
    syncing.add(id)
    waiting.push(id)
  }
  void emit()
  pump()
}

/** Same page = same key: no scheme, "www.", "#…", trailing "/" or letter case. */
function pageKey(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`)
    return (u.hostname.replace(/^www\./i, '') + u.pathname.replace(/\/+$/, '') + u.search).toLowerCase()
  } catch {
    return url.trim().toLowerCase()
  }
}

/** Duplicate = same company name, website and career page (letter case, "www.", "#…", trailing "/" ignored). */
const entryKey = (e: Pick<DbEntry, 'name' | 'domain' | 'careersUrl'>): string =>
  [e.name.trim().replace(/\s+/g, ' ').toLowerCase(), pageKey(e.domain), pageKey(e.careersUrl)].join('|')

/** Removes duplicate entries (keeps the oldest). Decided from name + website + career page only; links are not read. */
async function removeDuplicates(): Promise<void> {
  const all = await read()
  const seen = new Set<string>()
  const removed = new Set<string>()
  for (const e of [...all].sort((x, y) => x.addedAt - y.addedAt)) {
    const k = entryKey(e)
    if (seen.has(k)) removed.add(e.id)
    else seen.add(k)
  }
  if (!removed.size) return
  const gone = all.filter((e) => removed.has(e.id))
  await localStore.write(KEY, all.filter((e) => !removed.has(e.id)))
  logStore.add('data', `Database: ${gone.length} duplicate ${gone.length === 1 ? 'entry' : 'entries'} removed`, gone.map((e) => `${e.name} — ${e.domain} — ${e.careersUrl}`).join('\n'))
  await emit()
}

let cleanedOnStart = false

export const sourceDb = {
  async state(): Promise<DbState> {
    if (!cleanedOnStart) {
      cleanedOnStart = true
      await enqueue(removeDuplicates)
    }
    return { entries: await read(), syncing: [...syncing], active: [...active] }
  },

  /** Saves new entries, then scrapes their career pages in the background. */
  async add(inputs: DbEntryInput[]): Promise<void> {
    const now = Date.now()
    // Duplicates (same name + website + career page) of the Database or of this batch are dropped before any scraping.
    const seen = new Set((await read()).map(entryKey))
    const skipped: DbEntryInput[] = []
    const fresh = inputs.filter((i) => {
      const k = entryKey(i)
      if (seen.has(k)) return skipped.push(i) < 0
      seen.add(k)
      return true
    })
    if (skipped.length)
      logStore.add('data', `Database: ${skipped.length} duplicate ${skipped.length === 1 ? 'website' : 'websites'} not added`, skipped.map((i) => `${i.name} — ${i.careersUrl}`).join('\n'))
    const added: DbEntry[] = fresh.map((i) => ({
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
    if (!added.length) return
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
    await enqueue(removeDuplicates)
    const ids = (await read()).filter((e) => !e.frozen && !syncing.has(e.id)).map((e) => e.id)
    scrape(ids)
  },

  onChange(l: Listener): () => void {
    listeners.add(l)
    return () => listeners.delete(l)
  }
}
