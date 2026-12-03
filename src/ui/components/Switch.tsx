// On/off switch with a label and optional slot (e.g. a help icon) after the label.
import type { ReactNode } from 'react'

interface Props {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  extra?: ReactNode
}

export default function Switch({ label, checked, onChange, extra }: Props) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-border'}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`}
        />
      </button>
      <span className="cursor-pointer select-none" onClick={() => onChange(!checked)}>
        {label}
      </span>
      {extra}
    </div>
  )
}
