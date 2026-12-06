// Text input + "Add" button (or Enter, or leaving the field) that adds the typed value as a removable chip.
// Used on the Dashboard for job titles and company names.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import Button from './Button'
import Chip from './Chip'

interface Props {
  label: string
  values: string[]
  onChange: (values: string[]) => void
  placeholder?: string
  required?: boolean
}

export default function ChipInput({ label, values, onChange, placeholder, required }: Props) {
  const [draft, setDraft] = useState('')

  const add = () => {
    const name = draft.trim()
    if (name && !values.some((c) => c.toLowerCase() === name.toLowerCase())) onChange([...values, name])
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">
        {label} {required ? <span className="text-danger">*</span> : <span className="text-xs">(optional)</span>}
      </span>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          onBlur={add}
          placeholder={placeholder}
          className="h-10 flex-1 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
        />
        <Button variant="secondary" icon={<Plus size={16} />} onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
      {values.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-2">
          {values.map((c) => (
            <Chip key={c} label={c} onRemove={() => onChange(values.filter((x) => x !== c))} />
          ))}
        </div>
      )}
    </div>
  )
}
