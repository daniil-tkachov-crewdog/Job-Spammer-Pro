// Shared data types used by both the UI (src/ui) and the core logic (src/core).
// Keep this file free of runtime code so both sides can import it safely.

export type JobType = 'full-time' | 'part-time' | 'remote' | 'on-site' | 'hybrid' | 'contract'

export type Seniority = 'trainee' | 'entry' | 'junior' | 'mid' | 'senior' | 'lead'

export type JobSource = 'companies' | 'job-boards' | 'agencies'

/** What the user wants to search for (Dashboard form). */
export interface SearchCriteria {
  jobTitle: string
  location: string
  companies: string[]
  jobTypes: JobType[]
  seniority: Seniority[]
}

export type WorkflowStatus = 'idle' | 'running' | 'paused'

export type LogType = 'system' | 'search' | 'link' | 'data' | 'ai-match' | 'cv' | 'action-required'

/** One line in the Logs screen. */
export interface LogEntry {
  id: string
  timestamp: number
  type: LogType
  message: string
  details?: string
}

/** User profile used to generate CVs (CV screen). */
export interface CVProfile {
  name: string
  phone: string
  location: string
  nationality: string
  latestJobTitle: string
}

/** The API exposed to the UI by the preload bridge as `window.api`. */
export interface Api {
  workflow: {
    start(criteria: SearchCriteria): Promise<WorkflowStatus>
    pause(): Promise<WorkflowStatus>
    resume(): Promise<WorkflowStatus>
    stop(): Promise<WorkflowStatus>
    getStatus(): Promise<WorkflowStatus>
    onStatus(cb: (status: WorkflowStatus) => void): () => void
  }
  logs: {
    list(): Promise<LogEntry[]>
    onNew(cb: (entry: LogEntry) => void): () => void
  }
  cv: {
    load(): Promise<CVProfile | null>
    save(profile: CVProfile): Promise<void>
  }
}
