// Company name input: type a name, click "Add" (or press Enter, or leave the field) to add it as a removable chip.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import Button from '../../components/Button'
import Chip from '../../components/Chip'

interface Props {
  companies: string[]
  onChange: (companies: string[]) => void
}

export default function CompanyInput({ companies, onChange }: Props) {
  const [draft, setDraft] = useState('')

  const add = () => {
    const name = draft.trim()
    if (name && !companies.some((c) => c.toLowerCase() === name.toLowerCase())) onChange([...companies, name])
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">
        Company name <span className="text-xs">(optional)</span>
      </span>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          onBlur={add}
          placeholder="e.g. Google"
          className="h-10 flex-1 rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent"
        />
        <Button variant="secondary" icon={<Plus size={16} />} onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
      {companies.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-2">
          {companies.map((c) => (
            <Chip key={c} label={c} onRemove={() => onChange(companies.filter((x) => x !== c))} />
          ))}
        </div>
      )}
    </div>
  )
}
