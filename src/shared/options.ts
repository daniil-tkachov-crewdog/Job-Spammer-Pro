// Fixed option lists shown in Dashboard dropdowns (job type, seniority).
import type { JobType, Seniority } from './types'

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
