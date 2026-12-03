// Fixed option lists shown in dropdowns and settings (job type, seniority, job sources, entry fields, CV retention).
import type { CvRetention, EntryField, JobSource, JobType, Seniority } from './types'

export const JOB_TYPE_OPTIONS: { value: JobType; label: string }[] = [
  { value: 'full-time', label: 'Full-time' },
  { value: 'part-time', label: 'Part-time' },
  { value: 'remote', label: 'Remote' },
  { value: 'on-site', label: 'On-site' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'contract', label: 'Contract' }
]

export const SENIORITY_OPTIONS: { value: Seniority; label: string }[] = [
  { value: 'trainee', label: 'Trainee program' },
  { value: 'entry', label: 'Entry level' },
  { value: 'junior', label: 'Junior' },
  { value: 'mid', label: 'Mid' },
  { value: 'senior', label: 'Senior' },
  { value: 'lead', label: 'Lead' }
]

export const JOB_SOURCE_OPTIONS: { value: JobSource; label: string; disabled?: boolean }[] = [
  { value: 'companies', label: 'Direct companies' },
  { value: 'job-boards', label: 'Job boards (coming soon)', disabled: true },
  { value: 'agencies', label: 'Recruitment agencies (coming soon)', disabled: true }
]

/** Dashboard field labels, in the same order as on the Dashboard. */
export const ENTRY_FIELD_OPTIONS: { value: EntryField; label: string }[] = [
  { value: 'jobTitle', label: 'Job title' },
  { value: 'location', label: 'Location' },
  { value: 'companies', label: 'Company name' },
  { value: 'jobTypes', label: 'Job type' },
  { value: 'seniority', label: 'Seniority level' },
  { value: 'sector', label: 'Business sector' }
]

/** "Keep CVs for" options of the Generate PDF CV step. */
export const CV_RETENTION_OPTIONS: { value: CvRetention; label: string }[] = [
  { value: 'after-application', label: 'Delete after application' },
  { value: '7d', label: '7 days' },
  { value: '14d', label: '14 days' },
  { value: '30d', label: '30 days' },
  { value: '3m', label: '3 months' },
  { value: '6m', label: '6 months' }
]
