// Fixed option lists shown in dropdowns and settings (job type, seniority, job sources, entry fields, CV retention, email providers).
import type { CandidateField, CvRetention, EmailProvider, EntryField, FormField, JobSource, JobType, SearchProcess, Seniority } from './types'

export const SEARCH_PROCESS_OPTIONS: { value: SearchProcess; label: string }[] = [
  { value: 'scripted', label: 'Scripted' },
  { value: 'ai', label: 'AI-based' },
  { value: 'database', label: 'Database Search' }
]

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
  { value: 'job-boards', label: 'Job boards' },
  { value: 'agencies', label: 'Recruitment agencies' }
]

/** Job boards are only searched through the Database (Job Search Process = Database Search). */
export const jobSourceAllowed = (source: JobSource, process: SearchProcess): boolean => source !== 'job-boards' || process === 'database'

export const searchProcessLabel = (process: SearchProcess | undefined): string =>
  SEARCH_PROCESS_OPTIONS.find((o) => o.value === process)?.label ?? 'AI-based'

/** Words used in UI labels and logs for the chosen job source ("Company name" / "Agency name", ...). */
export function jobSourceWords(source: JobSource): { one: string; many: string; One: string; Many: string } {
  return source === 'agencies'
    ? { one: 'agency', many: 'agencies', One: 'Agency', Many: 'Agencies' }
    : source === 'job-boards'
    ? { one: 'job board', many: 'job boards', One: 'Job board', Many: 'Job boards' }
    : { one: 'company', many: 'companies', One: 'Company', Many: 'Companies' }
}

/** Dashboard field labels, in the same order as on the Dashboard. */
export const ENTRY_FIELD_OPTIONS: { value: EntryField; label: string }[] = [
  { value: 'jobTitle', label: 'Job title' },
  { value: 'location', label: 'Location' },
  { value: 'companies', label: 'Company name' },
  { value: 'jobTypes', label: 'Job type' },
  { value: 'seniority', label: 'Seniority level' },
  { value: 'sector', label: 'Business sector' }
]

/** CV tab fields shown in the "Get candidate's data" step settings. */
export const CANDIDATE_FIELD_OPTIONS: { value: CandidateField; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'phone', label: 'Phone number' },
  { value: 'email', label: 'Email' },
  { value: 'linkedin', label: 'LinkedIn profile' },
  { value: 'location', label: 'Location' },
  { value: 'nationality', label: 'Nationality' },
  { value: 'jobTitle', label: 'Experience: Job title' },
  { value: 'companyName', label: 'Experience: Company name' },
  { value: 'companyLocation', label: 'Experience: Location' },
  { value: 'companyDescription', label: 'Experience: What the company does' },
  { value: 'role', label: 'Experience: Role description' },
  { value: 'years', label: 'Experience: Years at the company' },
  { value: 'education', label: 'Education' },
  { value: 'certificates', label: 'Certificates' },
  { value: 'languages', label: 'Languages' },
  { value: 'skills', label: 'Skills' },
  { value: 'careerChangeMode', label: 'Career change mode' }
]

/** Settings → Email Connector providers: IMAP server + where to create an app password. */
export const EMAIL_PROVIDERS: { value: EmailProvider; label: string; host: string; port: number; help: string }[] = [
  { value: 'gmail', label: 'Gmail', host: 'imap.gmail.com', port: 993, help: 'Turn on 2-Step Verification, then create an app password at myaccount.google.com/apppasswords.' },
  { value: 'outlook', label: 'Outlook / Hotmail', host: 'outlook.office365.com', port: 993, help: 'Create an app password in your Microsoft account security settings (needs two-step verification).' },
  { value: 'yahoo', label: 'Yahoo Mail', host: 'imap.mail.yahoo.com', port: 993, help: 'Create an app password in Yahoo Account Security → Generate app password.' },
  { value: 'icloud', label: 'iCloud Mail', host: 'imap.mail.me.com', port: 993, help: 'Create an app-specific password at account.apple.com → Sign-In and Security.' },
  { value: 'custom', label: 'Other (IMAP)', host: '', port: 993, help: 'Enter your provider\'s IMAP server (SSL/TLS) and your email password or app password.' }
]

/** Account → Personal Information fields shown in the "Fill up the forms" step settings. */
export const FORM_FIELD_OPTIONS: { value: FormField; label: string }[] = [
  { value: 'linkedin', label: 'LinkedIn profile' },
  { value: 'gender', label: 'Gender' },
  { value: 'genderSameAsBirth', label: 'Is your gender the same as assigned at birth?' },
  { value: 'pronouns', label: 'Pronouns' },
  { value: 'sexuality', label: 'Sexuality' },
  { value: 'nationality', label: 'Nationality' },
  { value: 'ethnicity', label: 'Ethnicity / Race' },
  { value: 'age', label: 'Age' },
  { value: 'religion', label: 'Religion' },
  { value: 'maritalStatus', label: 'Marital status' },
  { value: 'disability', label: 'Disability' },
  { value: 'veteranStatus', label: 'Veteran status' },
  { value: 'caringResponsibilities', label: 'Caring responsibilities' },
  { value: 'socioEconomicBackground', label: 'Socio-economic background' }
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
