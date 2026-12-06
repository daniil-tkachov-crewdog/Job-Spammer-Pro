// Workflow settings screen: shows the 3 workflow phases (Job Search, CV Generation, Application)
// with their settings and step-by-step flow. Each step has a settings icon that opens its settings pop-up.
// "Where to look" is one choice (companies, recruitment agencies or job boards); agencies change step 2 of the Search Flow.
// Job Search Process = Database Search shows the Database flow (job boards are searched only this way).
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, Settings, UserPlus, type LucideIcon } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import Button from '../../components/Button'
import Modal from '../../components/Modal'
import EntryDataSettings from './EntryDataSettings'
import PdfCvSettings from './PdfCvSettings'
import CandidateDataSettings from './CandidateDataSettings'
import FormFieldsSettings from './FormFieldsSettings'
import CreateAccountSettings from './CreateAccountSettings'
import FilterSettings from './FilterSettings'
import TextSettingEditor from './TextSettingEditor'
import { api, useJobSource } from '../../hooks/useApi'
import { JOB_SOURCE_OPTIONS, jobSourceAllowed, searchProcessLabel } from '../../../shared/options'
import type { JobSource, SearchProcess } from '../../../shared/types'

const ENTRY_DATA_STEP = 'Get the entry data'
const JOB_SOURCES_STEP = 'Identify job sources'
const WEB_SEARCH_STEP = 'Run web search query'
const CANDIDATE_DATA_STEP = "Get candidate's data"
const CUSTOMISE_CV_STEP = 'Customise the CV'
const FILL_FORMS_STEP = 'Fill up the forms'
const CREATE_ACCOUNT_STEP = 'Create an account'
const PDF_CV_STEP ='Generate PDF customised CV and prepare it for the application process'

const AGENCY_SOURCES_STEP = 'Identify recruitment agencies'

const searchSteps = (sourcesStep: string) => [
  ENTRY_DATA_STEP,
  sourcesStep,
  WEB_SEARCH_STEP,
  'Analyse the search results and identify advertised job adverts',
  'Save the job advert pages found and proved relevant'
]

/** Steps of the "Scripted" Job Search Process (Dashboard choice). */
const SCRIPTED_ENTRY_DATA_STEP = 'Get Entry Data'
const SCRIPTED_JOB_SOURCES_STEP = 'Identify job sources (AI)'
const SCRIPTED_AGENCY_SOURCES_STEP = 'Identify recruitment agencies (AI)'
const SCRIPTED_FILTER_STEP = 'Filter out potential job adverts'
const SCRIPTED_VERIFY_STEP = 'Verify them (AI)'
const scriptedSearchSteps = (sourcesStep: string) => [
  SCRIPTED_ENTRY_DATA_STEP,
  sourcesStep,
  SCRIPTED_FILTER_STEP,
  SCRIPTED_VERIFY_STEP,
  'Save the job advert pages'
]

/** Steps of the "Database Search" Job Search Process (Dashboard choice): no AI. */
const DATABASE_SEARCH_STEPS = [
  ENTRY_DATA_STEP,
  'Get the Database data (non-frozen entries of the "Where to look" type)',
  'Filter out unsuitable jobs: job title, location, seniority, job type (script only, no AI)',
  'Verify the job is live (the page opens in the Browser tab with no errors)'
]

const CV_STEPS = [
  CANDIDATE_DATA_STEP,
  'Get the job description text',
  CUSTOMISE_CV_STEP,
  PDF_CV_STEP
]

const APPLY_STEPS = [
  'Click the Apply button',
  CREATE_ACCOUNT_STEP,
  FILL_FORMS_STEP,
  'Upload CV file',
  'Finish application process'
]

function Block({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-6">
      <h2 className="mb-5 flex items-center gap-3 text-lg font-semibold">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-sm text-white">{index}</span>
        {title}
      </h2>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  )
}

function SubBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2/40 p-4">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {children}
    </div>
  )
}

/** Steps with their own icon next to the name. */
const STEP_ICONS: Record<string, LucideIcon> = { [CREATE_ACCOUNT_STEP]: UserPlus }

function StepList({ steps, onOpenSettings }: { steps: string[]; onOpenSettings: (step: string) => void }) {
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((s, i) => (
        <li key={s} className="flex items-start gap-3 text-sm">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-xs text-muted">
            {i + 1}
          </span>
          <span className="flex flex-1 items-center gap-2 pt-0.5">
            {STEP_ICONS[s] && (() => {
              const Icon = STEP_ICONS[s]
              return <Icon size={16} className="shrink-0 text-accent" />
            })()}
            {s}
          </span>
          <button
            type="button"
            onClick={() => onOpenSettings(s)}
            className="rounded-md p-1 text-muted transition-colors hover:bg-surface-2 hover:text-accent"
            aria-label={`Settings: ${s}`}
            title="Step settings"
          >
            <Settings size={16} />
          </button>
        </li>
      ))}
    </ol>
  )
}

/** Settings pop-up for one workflow step. Steps without settings yet show an empty state. */
function StepSettingsModal({ step, onClose }: { step: string; onClose: () => void }) {
  return (
    <Modal title={step} onClose={onClose}>
      {step === ENTRY_DATA_STEP || step === SCRIPTED_ENTRY_DATA_STEP ? (
        <EntryDataSettings onSaved={onClose} />
      ) : step === CANDIDATE_DATA_STEP ? (
        <CandidateDataSettings onSaved={onClose} />
      ) : step === CREATE_ACCOUNT_STEP ? (
        <CreateAccountSettings onSaved={onClose} />
      ) : step === FILL_FORMS_STEP ? (
        <FormFieldsSettings onSaved={onClose} />
      ) : step === CUSTOMISE_CV_STEP ? (
        <TextSettingEditor
          setting="customiseCvPrompt"
          label="AI prompt"
          hint="Prompt the AI uses to write a 1-2 page CV for each job. Filled in automatically: {JOB_DESCRIPTION} from 'Get the job description text', {CANDIDATE_DATA} = CV tab fields ticked in 'Get candidate's data', {CAREER_CHANGE_MODE} from the CV tab, {TODAY} = today's date."
          rows={18}
          onSaved={onClose}
        />
      ) : step === PDF_CV_STEP ? (
        <PdfCvSettings onSaved={onClose} />
      ) : step === WEB_SEARCH_STEP ? (
        <TextSettingEditor
          setting="jobLinksPrompt"
          label="AI prompt: pick job adverts"
          hint="The app opens each company's careers pages (up to 25), keeps only the links and sends them here as {LINKS}. {COMPANY_NAME} and the Dashboard {X} values are filled in too."
          rows={10}
          onSaved={onClose}
        />
      ) : step === SCRIPTED_FILTER_STEP ? (
        <FilterSettings onSaved={onClose} />
      ) : step === SCRIPTED_VERIFY_STEP ? (
        <TextSettingEditor
          setting="verifyJobsPrompt"
          aiOptions
          label="AI prompt: verify job adverts"
          hint="Sent once per company with only the pages the filter kept, as {PAGES} (URL, page title, short text). {COMPANY_NAME} and the Dashboard {X} values are filled in too."
          rows={12}
          onSaved={onClose}
        />
      ) : step === AGENCY_SOURCES_STEP || step === SCRIPTED_AGENCY_SOURCES_STEP ? (
        <TextSettingEditor
          setting="agencySourcesPrompt"
          aiOptions
          label="AI prompt"
          hint="Prompt the AI uses to pick the recruitment agencies to search (their own websites only). {X} placeholders are filled from the Dashboard; {COMPANY_COUNT} is the number of agencies."
          rows={12}
          onSaved={onClose}
        />
      ) : step === JOB_SOURCES_STEP || step === SCRIPTED_JOB_SOURCES_STEP ? (
        <TextSettingEditor
          setting="jobSourcesPrompt"
          label="AI prompt"
          hint="Prompt the AI uses to pick the companies to search. {X} placeholders are filled from the Dashboard; {COMPANY_COUNT} is the number of companies."
          rows={10}
          onSaved={onClose}
        />
      ) : (
        <p className="text-sm text-muted">No settings yet.</p>
      )}
    </Modal>
  )
}

export default function WorkflowSettings({ onBack }: { onBack: () => void }) {
  const [source, setSource] = useJobSource()
  const [cvEnabled, setCvEnabled] = useState(true)
  const [openStep, setOpenStep] = useState<string | null>(null)
  // Job Search Process is chosen on the Dashboard; shown here read-only (old saved data = AI-based).
  const [searchProcess, setSearchProcess] = useState<SearchProcess>('ai')
  useEffect(() => {
    api.dashboard.load().then((saved) => setSearchProcess(saved?.searchProcess ?? 'ai'))
  }, [])


  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader
        title="Workflow"
        subtitle="How the app finds jobs, generates CVs and applies."
        right={
          <Button variant="secondary" icon={<ArrowLeft size={16} />} onClick={onBack}>
            Back
          </Button>
        }
      />

      <div className="flex flex-col gap-6">
        <Block index={1} title="Job Search">
          <SubBlock title="Settings">
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm text-muted">Where to look</span>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as JobSource)}
                  className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
                >
                  {JOB_SOURCE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value} disabled={o.disabled || !jobSourceAllowed(o.value, searchProcess)}>
                      {o.label}
                      {jobSourceAllowed(o.value, searchProcess) ? '' : ' (Database Search only)'}
                    </option>
                  ))}
                </select>
              </label>
              <TextSettingEditor setting="searchQuery" label="Google search query" rows={4} code />
              <div className="flex flex-col gap-1.5">
                <span className="text-sm text-muted">Job Search Process</span>
                <div className="flex h-10 items-center rounded-lg border border-border bg-surface-2 px-3 text-sm">
                  {searchProcessLabel(searchProcess)}
                </div>
                <span className="text-xs text-muted">Change it on the Dashboard.</span>
              </div>
            </div>
          </SubBlock>
          <SubBlock title="Search Flow">
            <StepList
              steps={
                searchProcess === 'database'
                  ? DATABASE_SEARCH_STEPS
                  : searchProcess === 'scripted'
                  ? scriptedSearchSteps(source === 'agencies' ? SCRIPTED_AGENCY_SOURCES_STEP : SCRIPTED_JOB_SOURCES_STEP)
                  : searchSteps(source === 'agencies' ? AGENCY_SOURCES_STEP : JOB_SOURCES_STEP)
              }
              onOpenSettings={setOpenStep}
            />
          </SubBlock>
        </Block>

        <Block index={2} title="CV Generation">
          <SubBlock title="Settings">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={cvEnabled} onChange={(e) => setCvEnabled(e.target.checked)} className="sr-only" />
              <span
                className={`flex h-4 w-4 items-center justify-center rounded border ${
                  cvEnabled ? 'border-accent bg-accent' : 'border-border'
                }`}
              >
                {cvEnabled && <Check size={12} />}
              </span>
              Enable CV generation tool
            </label>
          </SubBlock>
          <SubBlock title="CV Generation Flow">
            <StepList steps={CV_STEPS} onOpenSettings={setOpenStep} />
          </SubBlock>
        </Block>

        <Block index={3} title="Application Process">
          <SubBlock title="Settings">
            <p className="text-sm text-muted">No settings yet.</p>
          </SubBlock>
          <SubBlock title="Application Flow">
            <StepList steps={APPLY_STEPS} onOpenSettings={setOpenStep} />
          </SubBlock>
        </Block>
      </div>

      {openStep && <StepSettingsModal step={openStep} onClose={() => setOpenStep(null)} />}
    </div>
  )
}
