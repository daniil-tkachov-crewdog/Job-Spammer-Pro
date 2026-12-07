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

/** Same career page = same key: no scheme, "www.", "#…", trailing "/" or letter case. */
function pageKey(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`)
    return (u.hostname.replace(/^www\./i, '') + u.pathname.replace(/\/+$/, '') + u.search).toLowerCase()
  } catch {
    return url.trim().toLowerCase()
  }
}

/** Removes entries with the same career page (keeps the oldest), and duplicate links inside each entry. */
async function removeDuplicates(): Promise<void> {
  const all = await read()
  const seen = new Set<string>()
  const removed: DbEntry[] = []
  let linkDupes = 0
  const kept = [...all]
    .sort((a, b) => a.addedAt - b.addedAt)
    .filter((e) => {
      const k = pageKey(e.careersUrl)
      if (seen.has(k)) return removed.push(e) < 0
      seen.add(k)
      return true
    })
    .map((e) => {
      const jobs = [...new Map(e.jobs.map((j) => [j.replace(/#.*$/, '').replace(/\/$/, ''), j])).values()]
      linkDupes += e.jobs.length - jobs.length
      return jobs.length === e.jobs.length ? e : { ...e, jobs }
    })
  if (!removed.length && !linkDupes) return
  const keptIds = new Set(kept.map((e) => e.id))
  await localStore.write(KEY, all.filter((e) => keptIds.has(e.id)).map((e) => kept.find((k) => k.id === e.id)!))
  if (removed.length)
    logStore.add('data', `Database: ${removed.length} duplicate ${removed.length === 1 ? 'entry' : 'entries'} removed`, removed.map((e) => `${e.name} — ${e.careersUrl}`).join('\n'))
  if (linkDupes) logStore.add('data', `Database: ${linkDupes} duplicate links removed`)
  await emit()
}

let cleanedOnStart = false

export const sourceDb = {
  async state(): Promise<DbState> {
    if (!cleanedOnStart) {
      cleanedOnStart = true
      await enqueue(removeDuplicates)
    }
    return { entries: await read(), syncing: [...syncing] }
  },

  /** Saves new entries, then scrapes their career pages in the background. */
  async add(inputs: DbEntryInput[]): Promise<void> {
    const now = Date.now()
    // Career pages already in the Database (or repeated in this batch) are not added again.
    const seen = new Set((await read()).map((e) => pageKey(e.careersUrl)))
    const skipped: DbEntryInput[] = []
    const fresh = inputs.filter((i) => {
      const k = pageKey(i.careersUrl)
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
