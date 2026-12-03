// Builds one Google search query per company from the saved query template.
// - {COMPANY_DOMAIN} / {COMPANY_NAME}: the company from "Identify job sources".
// - {JOB_TITLE} / {LOCATION} / {SECTOR}: the Dashboard value; the term (with its quotes) is removed if the field is unused.
// - Groups like ({SENIORITY_1} OR {SENIORITY_2}) / ("{JOB_TYPE_1}" OR "{JOB_TYPE_2}") are rebuilt with every
//   selected value, e.g. ("Senior" OR "Lead"), or removed if none is selected.
import type { EntryLists } from './entryData'
import type { Company } from './jobSources'

const GROUP_RE = /\(([^()]*\{(SENIORITY|JOB_TYPE)_\d+\}[^()]*)\)/g

export function buildSearchQuery(template: string, lists: EntryLists, company: Company): string {
  let q = template.replace(GROUP_RE, (_m, inner: string, key: 'SENIORITY' | 'JOB_TYPE') => {
    const items = lists[key]
    if (!items.length) return ''
    const quoted = inner.includes(`"{${key}_`)
    const terms = items.map((v) => (quoted || v.includes(' ') ? `"${v}"` : v))
    return terms.length === 1 ? terms[0] : `(${terms.join(' OR ')})`
  })

  const single: Record<string, string> = {
    COMPANY_DOMAIN: company.domain,
    COMPANY_NAME: company.name,
    JOB_TITLE: lists.JOB_TITLE[0] ?? '',
    LOCATION: lists.LOCATION[0] ?? '',
    SECTOR: lists.SECTOR[0] ?? '',
    SENIORITY: lists.SENIORITY.join(' OR '),
    JOB_TYPE: lists.JOB_TYPE.join(' OR ')
  }
  q = q.replace(/"?\{([A-Z0-9_]+)\}"?/g, (m, k: string) => {
    if (!(k in single)) return m
    const v = single[k]
    if (!v) return ''
    return m.startsWith('"') && m.endsWith('"') ? `"${v}"` : v
  })

  return q.replace(/\s+/g, ' ').trim()
}
