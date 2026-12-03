// Saves and loads the per-step settings of the workflow (Settings → Workflow → step settings pop-ups).
// Currently: "Get the entry data" — which Dashboard fields are used in the job search.
import type { EntryDataSettings } from '../../shared/types'
import { ENTRY_FIELD_OPTIONS } from '../../shared/options'
import { localStore } from '../storage/localStore'
import { logStore } from '../logs/logStore'

const ENTRY_DATA_KEY = 'workflow-entry-data'

/** Default: every field is used. */
const DEFAULT_ENTRY_DATA = Object.fromEntries(ENTRY_FIELD_OPTIONS.map((o) => [o.value, true])) as EntryDataSettings

export const workflowSettings = {
  async loadEntryData(): Promise<EntryDataSettings> {
    return { ...DEFAULT_ENTRY_DATA, ...(await localStore.read<Partial<EntryDataSettings>>(ENTRY_DATA_KEY)) }
  },

  async saveEntryData(settings: EntryDataSettings): Promise<void> {
    await localStore.write(ENTRY_DATA_KEY, settings)
    const used = ENTRY_FIELD_OPTIONS.filter((o) => settings[o.value]).map((o) => o.label)
    logStore.add('system', 'Workflow settings saved: Get the entry data', `Used fields: ${used.length ? used.join(', ') : 'none'}`)
  }
}
