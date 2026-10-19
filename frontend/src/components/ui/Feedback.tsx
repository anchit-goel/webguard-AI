import { AlertOctagon, Inbox } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { ApiError } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn('skeleton brut animate-shimmer', className)} {...rest} />
}

export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  message?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('brut flex flex-col items-center bg-surface px-6 py-10 text-center shadow-brut', className)}>
      <div className="brut mb-4 -rotate-3 bg-zap p-3 text-ink shadow-brut-sm">{icon ?? <Inbox className="h-8 w-8" />}</div>
      <h3 className="text-xl">{title}</h3>
      {message && <p className="muted mt-2 max-w-md text-sm">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({
  error,
  onRetry,
  title = 'Something broke',
  className,
}: {
  error: unknown
  onRetry?: () => void
  title?: string
  className?: string
}) {
  const message = error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Unknown error'
  const code = error instanceof ApiError ? error.code : undefined
  return (
    <div role="alert" className={cn('brut bg-sev-critical/15 p-5 shadow-brut', className)}>
      <div className="flex items-start gap-3">
        <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg">{title}</h3>
          <p className="mt-1 break-words text-sm">{message}</p>
          {code && <p className="mt-1 font-mono text-xs opacity-80">code: {code}</p>}
          {onRetry && (
            <Button size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

/** `value` 0-100. Omit for an indeterminate animated bar. */
export function ProgressBar({ value, label, className }: { value?: number; label: string; className?: string }) {
  const indeterminate = value === undefined
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(value)}
      className={cn('brut relative h-6 overflow-hidden bg-surface', className)}
    >
      <div
        className={cn('h-full border-r-3 border-line bg-brand', indeterminate && 'stripes w-1/3 animate-marquee border-0')}
        style={indeterminate ? undefined : { width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}
