// Job adverts found by the Job Search stage ("Save the job advert pages"), saved to local storage.
// One entry per advert URL; finding the same URL again keeps the first "foundAt" and updates the rest.
import { localStore } from '../storage/localStore'

export interface JobAdvert {
  url: string
  company: string
  /** Job title / location from the page, '' if unknown. */
  title: string
  location: string
}

export interface SavedJobAdvert extends JobAdvert {
  foundAt: number
}

const KEY = 'job-adverts'

export const jobStore = {
  async list(): Promise<SavedJobAdvert[]> {
    return (await localStore.read<SavedJobAdvert[]>(KEY)) ?? []
  },

  /** Saves the adverts; returns how many were new. */
  async save(jobs: JobAdvert[]): Promise<number> {
    const all = new Map((await jobStore.list()).map((j) => [j.url, j]))
    let added = 0
    const now = Date.now()
    for (const j of jobs) {
      const old = all.get(j.url)
      if (!old) added++
      all.set(j.url, { ...j, foundAt: old?.foundAt ?? now })
    }
    await localStore.write(KEY, [...all.values()])
    return added
  }
}
