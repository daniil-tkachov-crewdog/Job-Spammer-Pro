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

/** Dashboard fields the user can include in / exclude from the job search. */
export type EntryField = keyof SearchCriteria

/** Settings for the "Get the entry data" step: true = the field is used in the search. */
export type EntryDataSettings = Record<EntryField, boolean>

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

/** OpenAI connection state shown by the AI connectors status dot. */
export type AiConnectionStatus = 'missing' | 'checking' | 'connected' | 'invalid' | 'unverified'

/** AI connector info sent to the UI. The full API key never leaves the main process. */
export interface AiConnectorInfo {
  keyName: string
  maskedKey: string
  status: AiConnectionStatus
  message?: string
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
  dashboard: {
    load(): Promise<SearchCriteria | null>
    save(criteria: SearchCriteria): Promise<void>
  }
  workflowSettings: {
    loadEntryData(): Promise<EntryDataSettings>
    saveEntryData(settings: EntryDataSettings): Promise<void>
  }
  ai: {
    get(): Promise<AiConnectorInfo>
    /** `apiKey` empty = keep the saved key and only update the name / re-test. */
    save(keyName: string, apiKey: string): Promise<AiConnectorInfo>
    onStatus(cb: (info: AiConnectorInfo) => void): () => void
  }
}
