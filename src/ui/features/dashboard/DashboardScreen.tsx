// Dashboard screen: search criteria form (job titles — each runs its own workflow, one after another — location, companies, job type, seniority,
// job search process, where to look) + workflow controls
// + the report of the latest workflow run.
import { useEffect, useRef, useState } from 'react'
import TextField from '../../components/TextField'
import MultiSelect from '../../components/MultiSelect'
import ScreenHeader from '../../components/ScreenHeader'
import ChipInput from '../../components/ChipInput'
import CompanyCountField from './CompanyCountField'
import WorkflowControls from './WorkflowControls'
import WorkflowReport from './WorkflowReport'
import JobTitleSuggestions from './JobTitleSuggestions'
import { JOB_SOURCE_OPTIONS, JOB_TYPE_OPTIONS, SEARCH_PROCESS_OPTIONS, SENIORITY_OPTIONS, jobSourceAllowed, jobSourceWords } from '../../../shared/options'
import type { JobSource, SearchCriteria, SearchProcess } from '../../../shared/types'
import { api, useJobSource, useWorkflowStatus } from '../../hooks/useApi'

const EMPTY: SearchCriteria = {
  jobTitle: '',
  jobTitles: [],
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
      // Old saved data has a single jobTitle only.
      if (saved) setCriteria({ ...EMPTY, ...saved, jobTitles: saved.jobTitles ?? (saved.jobTitle?.trim() ? [saved.jobTitle.trim()] : []) })
      loaded.current = true
    })
  }, [])
  useEffect(() => {
    if (!loaded.current) return
    const t = setTimeout(() => api.dashboard.save(criteria), 500)
    return () => clearTimeout(t)
  }, [criteria])

  // A job title added while the workflow runs joins the running queue.
  const status = useWorkflowStatus()
  // "Where to look" (same setting as Settings → Workflow): agencies / job boards rename the company fields.
  const [jobSource, setJobSource] = useJobSource()
  // Job boards are searched only with Database Search: another process falls back to Direct companies.
  useEffect(() => {
    if (loaded.current && !jobSourceAllowed(jobSource, criteria.searchProcess)) setJobSource('companies')
  }, [jobSource, criteria.searchProcess])
  const w = jobSourceWords(jobSource)
  const setJobTitles = (titles: string[]) => {
    if (status !== 'idle') titles.filter((t) => !criteria.jobTitles.includes(t)).forEach((t) => void api.workflow.enqueue(t))
    set('jobTitles', titles)
  }

  const isValid = criteria.jobTitles.length > 0 && criteria.location.trim() !== '' && criteria.companyCount >= 1

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader title="Dashboard" subtitle="Tell the app what to look for, then press Start." />

      <div className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6">
        <div className="flex flex-col gap-2">
          <ChipInput label="Job title" required values={criteria.jobTitles} onChange={setJobTitles} placeholder="e.g. Frontend Developer" />
          <JobTitleSuggestions titles={criteria.jobTitles} onAdd={(t) => setJobTitles([...criteria.jobTitles, t])} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <TextField label="Location" required value={criteria.location} onChange={(v) => set('location', v)} placeholder="e.g. London, UK" />
        </div>

        <ChipInput
          label={`${w.One} name`}
          values={criteria.companies}
          onChange={(v) => set('companies', v)}
          placeholder={jobSource === 'agencies' ? 'e.g. Hays' : 'e.g. Google'}
        />

        <div className="grid grid-cols-2 gap-4">
          <CompanyCountField value={criteria.companyCount} onChange={(v) => set('companyCount', v)} one={w.one} many={w.many} />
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
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-muted">Where to look</span>
            <select
              value={jobSource}
              onChange={(e) => setJobSource(e.target.value as JobSource)}
              className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
            >
              {JOB_SOURCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value} disabled={!jobSourceAllowed(o.value, criteria.searchProcess)}>
                  {o.label}
                  {jobSourceAllowed(o.value, criteria.searchProcess) ? '' : ' (Database Search only)'}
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
