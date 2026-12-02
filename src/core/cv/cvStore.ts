// Saves and loads the user's CV profile (CV screen) to local storage.
// Future: CV generation tailored to a job description will live in this folder.
import type { CVProfile } from '../../shared/types'
import { localStore } from '../storage/localStore'

const KEY = 'cv-profile'

export const cvStore = {
  load: (): Promise<CVProfile | null> => localStore.read<CVProfile>(KEY),
  save: (profile: CVProfile): Promise<void> => localStore.write(KEY, profile)
}
