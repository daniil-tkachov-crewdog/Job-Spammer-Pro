// Job Search stage, "Scripted" branch (Dashboard → Job Search Process = Scripted).
// Steps are not built yet: the branch only logs that and ends.
import { logStore } from '../../logs/logStore'
import type { EntryValues } from './entryData'

/** Returns true if the branch finished, false if it failed or is not available. */
export async function runScriptedSearch(_values: EntryValues, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return false
  logStore.add('error', 'Scripted job search is not built yet', 'Choose "AI-based" in Dashboard → Job Search Process to run the current search.')
  return false
}
