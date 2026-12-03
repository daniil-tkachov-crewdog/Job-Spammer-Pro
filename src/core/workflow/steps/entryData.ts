// Step 1 "Get the entry data": takes the Dashboard data, keeps only the fields ticked in the step settings,
// and turns it into {X} placeholder values for prompts (unused/empty fields become "any") and raw lists for
// the Google search query (unused/empty fields are left out of the query).
import type { SearchCriteria } from '../../../shared/types'
import { JOB_TYPE_OPTIONS, SENIORITY_OPTIONS } from '../../../shared/options'
import { workflowSettings } from '../workflowSettings'

export type EntryValues = Record<string, string>
/** Ticked, non-empty field values for the search query. Empty list = field not used. */
export type EntryLists = Record<'JOB_TITLE' | 'LOCATION' | 'JOB_TYPE' | 'SENIORITY' | 'SECTOR', string[]>

const ANY = 'any'

const labelList = <T extends string>(values: T[], options: { value: T; label: string }[]): string[] =>
  values.map((v) => options.find((o) => o.value === v)?.label ?? v)
const labels = <T extends string>(values: T[], options: { value: T; label: string }[]): string =>
  labelList(values, options).join(' or ')

export async function getEntryData(c: SearchCriteria): Promise<{ values: EntryValues; lists: EntryLists }> {
  const use = await workflowSettings.loadEntryData()
  const pick = (on: boolean, v: string): string => (on && v.trim() ? v.trim() : ANY)

  const values: EntryValues = {
    JOB_TITLE: pick(use.jobTitle, c.jobTitle),
    LOCATION: pick(use.location, c.location),
    COMPANIES: pick(use.companies, c.companies.join(', ')),
    JOB_TYPE: pick(use.jobTypes, labels(c.jobTypes, JOB_TYPE_OPTIONS)),
    SENIORITY: pick(use.seniority, labels(c.seniority, SENIORITY_OPTIONS)),
    SECTOR: pick(use.sector, c.sector ?? ''),
    COMPANY_COUNT: String(c.companyCount)
  }
  const one = (on: boolean, v: string): string[] => (on && v.trim() ? [v.trim()] : [])
  const lists: EntryLists = {
    JOB_TITLE: one(use.jobTitle, c.jobTitle),
    LOCATION: one(use.location, c.location),
    JOB_TYPE: use.jobTypes ? labelList(c.jobTypes, JOB_TYPE_OPTIONS) : [],
    SENIORITY: use.seniority ? labelList(c.seniority, SENIORITY_OPTIONS) : [],
    SECTOR: one(use.sector, c.sector ?? '')
  }
  return { values, lists }
}

/** Replaces every {KEY} in `template` with its value. Unknown placeholders are left as they are. */
export function fillTemplate(template: string, values: EntryValues): string {
  return template.replace(/\{([A-Z0-9_]+)\}/g, (m, k: string) => values[k] ?? m)
}

/** One "KEY: value" per line, for logs. */
export function describeValues(values: EntryValues): string {
  return Object.entries(values)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')
}
