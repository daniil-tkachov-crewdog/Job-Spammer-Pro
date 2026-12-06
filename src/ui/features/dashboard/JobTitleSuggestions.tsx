// Dashboard "Suggest job titles" button (active once 1+ job titles are entered): asks the AI for 3–5 other names of
// the same job and shows them as chips; clicking a chip adds it to the job titles.
import { useState } from 'react'
import { Loader2, Plus, Sparkles } from 'lucide-react'
import Button from '../../components/Button'
import { api } from '../../hooks/useApi'

interface Props {
  titles: string[]
  onAdd: (title: string) => void
}

export default function JobTitleSuggestions({ titles, onAdd }: Props) {
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const suggest = async () => {
    setLoading(true)
    setError('')
    try {
      const list = await api.ai.suggestJobTitles(titles)
      setSuggestions(list)
      if (!list.length) setError('No new suggestions.')
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err))
    } finally {
      setLoading(false)
    }
  }

  const have = new Set(titles.map((t) => t.toLowerCase()))
  const shown = suggestions.filter((s) => !have.has(s.toLowerCase()))

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        className="h-8 px-3 text-xs"
        icon={loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
        disabled={!titles.length || loading}
        onClick={() => void suggest()}
      >
        Suggest job titles
      </Button>
      {shown.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onAdd(s)}
          className="flex h-8 items-center gap-1 rounded-full border border-dashed border-accent/60 px-3 text-xs text-accent hover:bg-accent/10"
          title="Add this job title"
        >
          <Plus size={12} />
          {s}
        </button>
      ))}
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  )
}
