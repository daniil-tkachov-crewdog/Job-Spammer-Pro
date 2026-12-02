// Labeled text input with optional "required" marker and error message.
import type { InputHTMLAttributes } from 'react'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  error?: string
}

export default function TextField({ label, value, onChange, required, error, ...rest }: Props) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">
        {label} {required ? <span className="text-danger">*</span> : <span className="text-xs">(optional)</span>}
      </span>
      <input
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 rounded-lg border bg-surface-2 px-3 text-sm outline-none transition-colors focus:border-accent ${
          error ? 'border-danger' : 'border-border'
        }`}
      />
      {error && <span className="text-xs text-danger">{error}</span>}
    </label>
  )
}
