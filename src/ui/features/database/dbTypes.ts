// Labels of the Database entry types (filter + Add pop-up).
import type { JobSource } from '../../../shared/types'

export const DB_TYPE_OPTIONS: { value: JobSource; label: string }[] = [
  { value: 'companies', label: 'Direct companies' },
  { value: 'agencies', label: 'Agencies' },
  { value: 'job-boards', label: 'Job boards' }
]
