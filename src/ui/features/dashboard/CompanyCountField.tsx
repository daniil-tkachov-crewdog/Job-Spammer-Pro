// Number of companies (or agencies) the AI should find ("Identify job sources" step), with a "?" hover tip on the recommended amount.
import { HelpCircle } from 'lucide-react'

const MIN = 1
const MAX = 100

const tip = (one: string, many: string) =>
  `Recommended: 10–20. Each ${one} is one Google search. Fewer than 10 can miss good ${one === 'company' ? 'employers' : many}; more than 25 adds weaker matches, more searches and higher AI cost.`

interface Props {
  value: number
  onChange: (value: number) => void
  /** Words for the chosen job source, e.g. "agency" / "agencies". */
  one?: string
  many?: string
}

export default function CompanyCountField({ value, onChange, one = 'company', many = 'companies' }: Props) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1.5 text-sm text-muted">
        Number of {many} <span className="text-danger">*</span>
        <span className="group relative inline-flex">
          <HelpCircle size={14} className="cursor-help" />
          <span
            role="tooltip"
            className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-64 -translate-x-1/2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs text-text opacity-0 shadow-lg transition-opacity group-hover:opacity-100"
          >
            {tip(one, many)}
          </span>
        </span>
      </span>
      <input
        type="number"
        min={MIN}
        max={MAX}
        value={value || ''}
        onChange={(e) => onChange(Math.min(MAX, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
        className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
      />
    </label>
  )
}
