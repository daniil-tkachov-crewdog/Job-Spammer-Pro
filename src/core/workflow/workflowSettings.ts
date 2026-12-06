// Saves and loads the per-step settings of the workflow (Settings → Workflow → step settings pop-ups).
// "Get the entry data": which Dashboard fields are used in the job search.
// "Get candidate's data": which CV tab fields are used in CV generation.
// "Fill up the forms": which Personal Information fields are used to fill application forms, and its AI prompt.
// "Generate PDF customised CV": CV storage folder, ID in file name, how long CVs are kept.
// Text settings: Google search query (Job Search settings) and the "Identify job sources" AI prompt.
// "Where to look" (Job Search settings): direct companies or recruitment agencies, one at a time.
// "Filter out potential job adverts" (Scripted search): URL limit, AI check, page reading, AI keep decision.
import type { AiModelSettings, CandidateDataSettings, EntryDataSettings, FilterStepSettings, FormFieldsSettings, JobSource, PdfCvSettings, WorkflowTextSetting } from '../../shared/types'
import { SEARCH_QUERY_TEMPLATE } from '../../shared/searchQuery'
import {
  AGENCY_SOURCES_PROMPT_TEMPLATE,
  APPLY_FORM_PROMPT_TEMPLATE,
  CAREER_LINKS_PROMPT_TEMPLATE,
  CUSTOMISE_CV_PROMPT_TEMPLATE,
  JOB_LINKS_PROMPT_TEMPLATE,
  JOB_SOURCES_PROMPT_TEMPLATE,
  KEEP_PAGES_PROMPT_TEMPLATE,
  LEGACY_JOB_SOURCES_PROMPTS,
  VERIFY_JOBS_PROMPT_TEMPLATE
} from '../../shared/prompts'
import { CANDIDATE_FIELD_OPTIONS, CV_RETENTION_OPTIONS, ENTRY_FIELD_OPTIONS, FORM_FIELD_OPTIONS, JOB_SOURCE_OPTIONS } from '../../shared/options'
import { localStore } from '../storage/localStore'
import { logStore } from '../logs/logStore'

const ENTRY_DATA_KEY = 'workflow-entry-data'
const PDF_CV_KEY = 'workflow-pdf-cv'
const CANDIDATE_DATA_KEY = 'workflow-candidate-data'
const FORM_FIELDS_KEY = 'workflow-form-fields'
const FILTER_KEY = 'workflow-filter'
const JOB_SOURCE_KEY = 'workflow-job-source'

const jobSourceListeners = new Set<(source: JobSource) => void>()
/** Sources that can be chosen now (job boards: coming soon). */
const isUsable = (s: unknown): s is JobSource => JOB_SOURCE_OPTIONS.some((o) => o.value === s && !o.disabled)

const DEFAULT_FILTER: FilterStepSettings = {
  maxUrls: 300,
  aiCheck: { prompt: CAREER_LINKS_PROMPT_TEMPLATE, model: '', webSearch: false },
  timeoutSec: 15,
  concurrency: 6,
  aiKeep: { prompt: KEEP_PAGES_PROMPT_TEMPLATE, model: '', webSearch: false }
}

/** Default: every CV field is used. */
const DEFAULT_CANDIDATE_DATA = Object.fromEntries(CANDIDATE_FIELD_OPTIONS.map((o) => [o.value, true])) as CandidateDataSettings

/** Default: every Personal Information field is used. */
const DEFAULT_FORM_FIELDS = Object.fromEntries(FORM_FIELD_OPTIONS.map((o) => [o.value, true])) as FormFieldsSettings

const DEFAULT_PDF_CV:PdfCvSettings = { storage: 'app', folder: '', idGeneration: true, retention: '30d' }

/** Default: every field is used. */
const DEFAULT_ENTRY_DATA = Object.fromEntries(ENTRY_FIELD_OPTIONS.map((o) => [o.value, true])) as EntryDataSettings

const TEXT: Record<WorkflowTextSetting, { key: string; label: string; default: string }> = {
  searchQuery: { key: 'workflow-search-query', label: 'Google search query', default: SEARCH_QUERY_TEMPLATE },
  jobSourcesPrompt: { key: 'workflow-job-sources-prompt', label: 'Identify job sources prompt', default: JOB_SOURCES_PROMPT_TEMPLATE },
  agencySourcesPrompt: { key: 'workflow-agency-sources-prompt', label: 'Identify recruitment agencies prompt', default: AGENCY_SOURCES_PROMPT_TEMPLATE },
  jobLinksPrompt: { key: 'workflow-job-links-prompt', label: 'Run web search: pick job adverts prompt', default: JOB_LINKS_PROMPT_TEMPLATE },
  verifyJobsPrompt: { key: 'workflow-verify-jobs-prompt', label: 'Scripted search: verify job adverts prompt', default: VERIFY_JOBS_PROMPT_TEMPLATE },
  customiseCvPrompt: { key: 'workflow-customise-cv-prompt', label: 'Customise the CV prompt', default: CUSTOMISE_CV_PROMPT_TEMPLATE },
  applyFormPrompt: { key: 'workflow-apply-form-prompt', label: 'Fill up the forms prompt', default: APPLY_FORM_PROMPT_TEMPLATE }
}

export const workflowSettings = {
  async loadText(k: WorkflowTextSetting): Promise<string> {
    const saved = await localStore.read<string>(TEXT[k].key)
    if (saved === null) return TEXT[k].default
    // A saved copy of an old default prompt (not edited by the user) follows the new default.
    if (k === 'jobSourcesPrompt' && LEGACY_JOB_SOURCES_PROMPTS.includes(saved)) return TEXT[k].default
    return saved
  },

  async saveText(k: WorkflowTextSetting, value: string): Promise<void> {
    await localStore.write(TEXT[k].key, value)
    logStore.add('system', `Workflow settings saved: ${TEXT[k].label}`, value)
  },

  /** Model + web search for a prompt-only step (defaults: the AI connector's values). */
  async loadAiOptions(k: WorkflowTextSetting): Promise<AiModelSettings> {
    return { model: '', webSearch: null, ...(await localStore.read<Partial<AiModelSettings>>(`${TEXT[k].key}-ai`)) }
  },

  async saveAiOptions(k: WorkflowTextSetting, options: AiModelSettings): Promise<void> {
    await localStore.write(`${TEXT[k].key}-ai`, options)
    const search = options.webSearch === null ? 'AI connectors default' : options.webSearch ? 'on' : 'off'
    logStore.add('system', `Workflow settings saved: ${TEXT[k].label} model`, `Model: ${options.model || 'AI connectors default'}; web search: ${search}`)
  },

  async loadJobSource(): Promise<JobSource> {
    const saved = await localStore.read<JobSource>(JOB_SOURCE_KEY)
    return isUsable(saved) ? saved : 'companies'
  },

  async saveJobSource(source: JobSource): Promise<void> {
    if (!isUsable(source)) return
    await localStore.write(JOB_SOURCE_KEY, source)
    logStore.add('system', 'Workflow settings saved: Where to look', JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label)
    jobSourceListeners.forEach((l) => l(source))
  },

  onJobSourceChange(listener: (source: JobSource) => void): () => void {
    jobSourceListeners.add(listener)
    return () => jobSourceListeners.delete(listener)
  },

  async loadEntryData(): Promise<EntryDataSettings> {
    return { ...DEFAULT_ENTRY_DATA, ...(await localStore.read<Partial<EntryDataSettings>>(ENTRY_DATA_KEY)) }
  },

  async saveEntryData(settings: EntryDataSettings): Promise<void> {
    await localStore.write(ENTRY_DATA_KEY, settings)
    const used = ENTRY_FIELD_OPTIONS.filter((o) => settings[o.value]).map((o) => o.label)
    logStore.add('system', 'Workflow settings saved: Get the entry data', `Used fields: ${used.length ? used.join(', ') : 'none'}`)
  },

  async loadCandidateData(): Promise<CandidateDataSettings> {
    return { ...DEFAULT_CANDIDATE_DATA, ...(await localStore.read<Partial<CandidateDataSettings>>(CANDIDATE_DATA_KEY)) }
  },

  async saveCandidateData(settings: CandidateDataSettings): Promise<void> {
    await localStore.write(CANDIDATE_DATA_KEY, settings)
    const used = CANDIDATE_FIELD_OPTIONS.filter((o) => settings[o.value]).map((o) => o.label)
    logStore.add('system', "Workflow settings saved: Get candidate's data", `Used fields: ${used.length ? used.join(', ') : 'none'}`)
  },

  async loadFormFields(): Promise<FormFieldsSettings> {
    return { ...DEFAULT_FORM_FIELDS, ...(await localStore.read<Partial<FormFieldsSettings>>(FORM_FIELDS_KEY)) }
  },

  async saveFormFields(settings: FormFieldsSettings): Promise<void> {
    await localStore.write(FORM_FIELDS_KEY, settings)
    const used = FORM_FIELD_OPTIONS.filter((o) => settings[o.value]).map((o) => o.label)
    logStore.add('system', 'Workflow settings saved: Fill up the forms', `Used fields: ${used.length ? used.join(', ') : 'none'}`)
  },

  async loadPdfCv(): Promise<PdfCvSettings> {
    return { ...DEFAULT_PDF_CV, ...(await localStore.read<Partial<PdfCvSettings>>(PDF_CV_KEY)) }
  },

  async savePdfCv(settings: PdfCvSettings): Promise<void> {
    await localStore.write(PDF_CV_KEY, settings)
    const where = settings.storage === 'custom' ? settings.folder : 'Job Spammer Storage'
    const keep = CV_RETENTION_OPTIONS.find((o) => o.value === settings.retention)?.label
    logStore.add(
      'system',
      'Workflow settings saved: Generate PDF CV',
      `Storage: ${where}; ID generation: ${settings.idGeneration ? 'on' : 'off'}; Keep CVs: ${keep}`
    )
  },

  async loadFilter(): Promise<FilterStepSettings> {
    const saved = await localStore.read<Partial<FilterStepSettings>>(FILTER_KEY)
    return {
      ...DEFAULT_FILTER,
      ...saved,
      aiCheck: { ...DEFAULT_FILTER.aiCheck, ...saved?.aiCheck },
      aiKeep: { ...DEFAULT_FILTER.aiKeep, ...saved?.aiKeep }
    }
  },

  async saveFilter(settings: FilterStepSettings): Promise<void> {
    await localStore.write(FILTER_KEY, settings)
    const ai = (s: FilterStepSettings['aiCheck']) => `model ${s.model || 'AI connectors default'}, web search ${s.webSearch ? 'on' : 'off'}`
    logStore.add(
      'system',
      'Workflow settings saved: Filter out potential job adverts',
      [
        `Collect URLs per company: ${settings.maxUrls}`,
        `AI check: ${ai(settings.aiCheck)}`,
        `Read each page: ${settings.concurrency} at a time, wait ${settings.timeoutSec}s`,
        `Decide whether to keep each page: ${ai(settings.aiKeep)}`,
        '',
        'AI check prompt:',
        settings.aiCheck.prompt,
        '',
        'Decide prompt:',
        settings.aiKeep.prompt
      ].join('\n')
    )
  }
}
