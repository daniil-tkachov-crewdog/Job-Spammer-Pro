// Browser toolbar: back / forward / reload / home buttons + editable URL field.
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Home, Loader2, RotateCw } from 'lucide-react'

interface Props {
  url: string
  loading: boolean
  onNavigate: (url: string) => void
  onBack: () => void
  onForward: () => void
  onReload: () => void
  onHome: () => void
}

function normalize(input: string): string {
  const v = input.trim()
  if (/^https?:\/\//i.test(v)) return v
  if (/^[\w-]+(\.[\w-]+)+/.test(v)) return `https://${v}`
  return `https://www.google.com/search?q=${encodeURIComponent(v)}`
}

const iconBtn = 'rounded-md p-2 text-muted hover:bg-surface-2 hover:text-text'

export default function AddressBar({ url, loading, onNavigate, onBack, onForward, onReload, onHome }: Props) {
  const [draft, setDraft] = useState(url)
  useEffect(() => {
    setDraft(url)
  }, [url])

  return (
    <div className="flex items-center gap-1 border-b border-border bg-surface px-3 py-2">
      <button className={iconBtn} onClick={onBack} aria-label="Back"><ArrowLeft size={16} /></button>
      <button className={iconBtn} onClick={onForward} aria-label="Forward"><ArrowRight size={16} /></button>
      <button className={iconBtn} onClick={onReload} aria-label="Reload">
        {loading ? <Loader2 size={16} className="animate-spin" /> : <RotateCw size={16} />}
      </button>
      <button className={iconBtn} onClick={onHome} aria-label="Home"><Home size={16} /></button>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && draft.trim() && onNavigate(normalize(draft))}
        className="ml-2 h-9 flex-1 rounded-full border border-border bg-surface-2 px-4 text-sm outline-none focus:border-accent"
      />
    </div>
  )
}
