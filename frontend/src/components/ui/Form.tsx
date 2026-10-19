import { Check } from 'lucide-react'
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const FIELD =
  'w-full border-3 border-line bg-surface px-3 py-2.5 font-sans text-sm text-fg rounded-brut shadow-brut-sm ' +
  'placeholder:text-[color:var(--c-muted)] focus-visible:-translate-x-0.5 focus-visible:-translate-y-0.5 transition-transform ' +
  'disabled:opacity-60 aria-[invalid=true]:bg-sev-critical/20 aria-[invalid=true]:border-sev-critical'

interface FieldProps {
  label: string
  hint?: string
  error?: string | null
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldProps>(function Input(
  { label, hint, error, className, id, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block font-display text-xs font-bold uppercase tracking-wider">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
        className={cn(FIELD, className)}
        {...rest}
      />
      {hint && !error && (
        <p id={`${inputId}-hint`} className="muted text-xs">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${inputId}-err`} role="alert" className="border-l-4 border-sev-critical pl-2 text-xs font-bold">
          {error}
        </p>
      )}
    </div>
  )
})

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldProps>(function Select(
  { label, hint, error, className, id, children, ...rest },
  ref,
) {
  const auto = useId()
  const selectId = id ?? auto
  return (
    <div className="space-y-1.5">
      <label htmlFor={selectId} className="block font-display text-xs font-bold uppercase tracking-wider">
        {label}
      </label>
      <select
        ref={ref}
        id={selectId}
        aria-invalid={!!error || undefined}
        className={cn(FIELD, 'cursor-pointer font-bold', className)}
        {...rest}
      >
        {children}
      </select>
      {hint && !error && <p className="muted text-xs">{hint}</p>}
      {error && (
        <p role="alert" className="border-l-4 border-sev-critical pl-2 text-xs font-bold">
          {error}
        </p>
      )}
    </div>
  )
})

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode
  description?: ReactNode
}

/** Native checkbox kept in the DOM (keyboard + screen reader support); the box is drawn with CSS. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className, id, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <label htmlFor={inputId} className={cn('group flex cursor-pointer items-start gap-3', className)}>
      <span className="relative mt-0.5 inline-flex h-7 w-7 shrink-0">
        <input ref={ref} id={inputId} type="checkbox" className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" {...rest} />
        <span
          aria-hidden
          className="brut flex h-7 w-7 items-center justify-center bg-surface shadow-brut-sm transition-colors peer-checked:bg-zap peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#facc15] peer-focus-visible:[box-shadow:0_0_0_7px_#000] [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100"
        >
          <Check className="h-5 w-5 text-ink" strokeWidth={4} />
        </span>
      </span>
      <span className="text-sm">
        <span className="font-bold">{label}</span>
        {description && <span className="muted mt-0.5 block text-xs">{description}</span>}
      </span>
    </label>
  )
})
