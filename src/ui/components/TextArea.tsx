// Labeled multi-line text input, styled like TextField.
import type { TextareaHTMLAttributes } from 'react'

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
}

export default function TextArea({ label, value, onChange, required, ...rest }: Props) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">
        {label} {required ? <span className="text-danger">*</span> : <span className="text-xs">(optional)</span>}
      </span>
      <textarea
        rows={3}
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="resize-y rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none transition-colors focus:border-accent disabled:opacity-50"
      />
    </label>
  )
}
