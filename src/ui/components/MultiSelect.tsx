// Dropdown that lets the user pick several options (checkbox list). Closes on outside click.
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

interface Option<T extends string> {
  value: T
  label: string
  disabled?: boolean
}

interface Props<T extends string> {
  label: string
  options: Option<T>[]
  value: T[]
  onChange: (value: T[]) => void
  placeholder?: string
  optional?: boolean
}

export default function MultiSelect<T extends string>({ label, options, value, onChange, placeholder = 'Any', optional = true }: Props<T>) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  const summary = options.filter((o) => value.includes(o.value)).map((o) => o.label).join(', ')

  return (
    <div className="flex flex-col gap-1.5" ref={ref}>
      <span className="text-sm text-muted">
        {label} {optional && <span className="text-xs">(optional)</span>}
      </span>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex h-10 w-full items-center justify-between rounded-lg border border-border bg-surface-2 px-3 text-left text-sm focus:border-accent"
        >
          <span className={`truncate ${summary ? '' : 'text-muted'}`}>{summary || placeholder}</span>
          <ChevronDown size={16} className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-border bg-surface-2 py-1 shadow-xl">
            {options.map((o) => {
              const checked = value.includes(o.value)
              return (
                <li key={o.value}>
                  <button
                    type="button"
                    disabled={o.disabled}
                    onClick={() => toggle(o.value)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded border ${
                        checked ? 'border-accent bg-accent' : 'border-border'
                      }`}
                    >
                      {checked && <Check size={12} />}
                    </span>
                    {o.label}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
