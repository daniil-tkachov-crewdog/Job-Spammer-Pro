// Dashboard screen: search criteria form (job title, location, companies, job type, seniority, job search process) + workflow controls
// + the report of the latest workflow run.
import { useEffect, useRef, useState } from 'react'
import TextField from '../../components/TextField'
import MultiSelect from '../../components/MultiSelect'
import ScreenHeader from '../../components/ScreenHeader'
import CompanyInput from './CompanyInput'
import CompanyCountField from './CompanyCountField'
import WorkflowControls from './WorkflowControls'
import WorkflowReport from './WorkflowReport'
import { JOB_TYPE_OPTIONS, SEARCH_PROCESS_OPTIONS, SENIORITY_OPTIONS } from '../../../shared/options'
import type { SearchCriteria, SearchProcess } from '../../../shared/types'
import { api } from '../../hooks/useApi'

const EMPTY: SearchCriteria = {
  jobTitle: '',
  location: '',
  companies: [],
  jobTypes: [],
  seniority: [],
  sector: '',
  companyCount: 10,
  searchProcess: 'ai'
}

export default function DashboardScreen() {
  const [criteria, setCriteria] = useState<SearchCriteria>(EMPTY)
  const set = <K extends keyof SearchCriteria>(key: K, value: SearchCriteria[K]) =>
    setCriteria((c) => ({ ...c, [key]: value }))

  // Load saved values once, then auto-save in the background (debounced) on every change.
  const loaded = useRef(false)
  useEffect(() => {
    api.dashboard.load().then((saved) => {
      if (saved) setCriteria({ ...EMPTY, ...saved })
      loaded.current = true
    })
  }, [])
  useEffect(() => {
    if (!loaded.current) return
    const t = setTimeout(() => api.dashboard.save(criteria), 500)
    return () => clearTimeout(t)
  }, [criteria])

  const isValid = criteria.jobTitle.trim() !== '' && criteria.location.trim() !== '' && criteria.companyCount >= 1

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader title="Dashboard" subtitle="Tell the app what to look for, then press Start." />

      <div className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6">
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Job title" required value={criteria.jobTitle} onChange={(v) => set('jobTitle', v)} placeholder="e.g. Frontend Developer" />
          <TextField label="Location" required value={criteria.location} onChange={(v) => set('location', v)} placeholder="e.g. London, UK" />
        </div>

        <CompanyInput companies={criteria.companies} onChange={(v) => set('companies', v)} />

        <div className="grid grid-cols-2 gap-4">
          <CompanyCountField value={criteria.companyCount} onChange={(v) => set('companyCount', v)} />
          <TextField label="Business sector" value={criteria.sector} onChange={(v) => set('sector', v)} placeholder="e.g. Hospitality, Engineering, Oil and Gas" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <MultiSelect label="Job type" options={JOB_TYPE_OPTIONS} value={criteria.jobTypes} onChange={(v) => set('jobTypes', v)} />
          <MultiSelect label="Seniority level" options={SENIORITY_OPTIONS} value={criteria.seniority} onChange={(v) => set('seniority', v)} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-muted">Job Search Process</span>
            <select
              value={criteria.searchProcess}
              onChange={(e) => set('searchProcess', e.target.value as SearchProcess)}
              className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
            >
              {SEARCH_PROCESS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <WorkflowControls criteria={criteria} canStart={isValid} />

      <WorkflowReport />
    </div>
  )
}
