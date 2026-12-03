// Saves and loads the Dashboard search criteria so the form keeps its values between app restarts.
import type { SearchCriteria } from '../../shared/types'
import { localStore } from '../storage/localStore'

const KEY = 'search-criteria'

export const dashboardStore = {
  load: (): Promise<SearchCriteria | null> => localStore.read<SearchCriteria>(KEY),
  save: (criteria: SearchCriteria): Promise<void> => localStore.write(KEY, criteria)
}
