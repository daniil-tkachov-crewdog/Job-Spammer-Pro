// Workflow settings screen: shows the 3 workflow phases (Job Search, CV Generation, Application)
// with their settings and step-by-step flow. Design only — state is local, not wired to core yet.
import { useState, type ReactNode } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import MultiSelect from '../../components/MultiSelect'
import Button from '../../components/Button'
import { JOB_SOURCE_OPTIONS } from '../../../shared/options'
import type { JobSource } from '../../../shared/types'

const SEARCH_STEPS = [
  'Get the entry data',
  'Identify job sources',
  'Run web search query',
  'Analyse the search results and identify advertised job adverts',
  'Save the job advert pages found and proved relevant'
]

const CV_STEPS = [
  "Get candidate's data",
  'Get the job description text',
  'Customise the CV',
  'Generate PDF customised CV and prepare it for the application process'
]

const APPLY_STEPS = [
  'Click the Apply button',
  'Fill up the forms',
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

function StepList({ steps }: { steps: string[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((s, i) => (
        <li key={s} className="flex items-start gap-3 text-sm">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-xs text-muted">
            {i + 1}
          </span>
          {s}
        </li>
      ))}
    </ol>
  )
}

export default function WorkflowSettings({ onBack }: { onBack: () => void }) {
  const [sources, setSources] = useState<JobSource[]>(['companies'])
  const [searchQuery, setSearchQuery] = useState('')
  const [cvEnabled, setCvEnabled] = useState(true)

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
              <MultiSelect
                label="Where to look"
                optional={false}
                options={JOB_SOURCE_OPTIONS}
                value={sources}
                onChange={setSources}
                placeholder="Select sources"
              />
              <label className="flex flex-col gap-1.5">
                <span className="text-sm text-muted">Google search query</span>
                <textarea
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  rows={3}
                  className="resize-y rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
                />
              </label>
            </div>
          </SubBlock>
          <SubBlock title="Search Flow">
            <StepList steps={SEARCH_STEPS} />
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
            <StepList steps={CV_STEPS} />
          </SubBlock>
        </Block>

        <Block index={3} title="Application Process">
          <SubBlock title="Settings">
            <p className="text-sm text-muted">No settings yet.</p>
          </SubBlock>
          <SubBlock title="Application Flow">
            <StepList steps={APPLY_STEPS} />
          </SubBlock>
        </Block>
      </div>
    </div>
  )
}
