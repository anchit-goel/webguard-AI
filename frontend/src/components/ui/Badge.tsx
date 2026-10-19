import type { HTMLAttributes } from 'react'
import { cn, titleCase } from '@/lib/utils'
import type { FindingStatus, ScanStatus, Severity, ToolStatus } from '@/types/api'

export function Badge({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap border-3 border-line px-2 py-0.5 font-mono text-xs font-bold uppercase rounded-brut',
        className,
      )}
      {...rest}
    />
  )
}

const SEVERITY_STYLE: Record<Severity, string> = {
  CRITICAL: 'bg-sev-critical text-ink',
  HIGH: 'bg-sev-high text-ink',
  MEDIUM: 'bg-sev-medium text-ink',
  LOW: 'bg-sev-low text-ink',
  INFO: 'bg-sev-info text-ink',
}
// Redundant glyph so severity never relies on colour alone (WCAG 1.4.1).
const SEVERITY_GLYPH: Record<Severity, string> = { CRITICAL: '▲▲', HIGH: '▲', MEDIUM: '◆', LOW: '▼', INFO: '●' }

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  return (
    <Badge className={cn(SEVERITY_STYLE[severity] ?? 'bg-surface text-fg', className)} data-severity={severity}>
      <span aria-hidden>{SEVERITY_GLYPH[severity]}</span>
      {severity}
    </Badge>
  )
}

const STATUS_STYLE: Record<FindingStatus, { cls: string; glyph: string; label: string }> = {
  confirmed: { cls: 'bg-brand-deep text-white', glyph: '✔', label: 'Confirmed' },
  potential: { cls: 'bg-brand-wash text-ink border-dashed', glyph: '?', label: 'Potential' },
  needs_review: { cls: 'bg-zap text-ink', glyph: '!', label: 'Needs review' },
  informational: { cls: 'bg-surface text-fg', glyph: 'i', label: 'Informational' },
  false_positive: { cls: 'bg-surface text-fg line-through', glyph: '✕', label: 'False positive' },
}

export function StatusBadge({ status, className }: { status: FindingStatus; className?: string }) {
  const s = STATUS_STYLE[status] ?? { cls: 'bg-surface text-fg', glyph: '·', label: titleCase(String(status)) }
  return (
    <Badge className={cn(s.cls, className)} data-status={status}>
      <span aria-hidden>{s.glyph}</span>
      {s.label}
    </Badge>
  )
}

const SCAN_STYLE: Record<ScanStatus, string> = {
  queued: 'bg-surface text-fg',
  running: 'bg-zap text-ink',
  completed: 'bg-sev-low text-ink',
  partial: 'bg-sev-high text-ink',
  failed: 'bg-sev-critical text-ink',
  cancelled: 'bg-brand-soft text-ink',
}

export function ScanStatusBadge({ status, className }: { status: ScanStatus; className?: string }) {
  return (
    <Badge className={cn(SCAN_STYLE[status] ?? 'bg-surface text-fg', className)} data-scan-status={status}>
      {status === 'running' && <span className="h-2 w-2 animate-blink rounded-full bg-ink" aria-hidden />}
      {status}
    </Badge>
  )
}

const TOOL_STYLE: Record<string, string> = {
  success: 'bg-sev-low text-ink',
  partial: 'bg-sev-high text-ink',
  error: 'bg-sev-critical text-ink',
  blocked: 'bg-sev-critical text-ink border-dashed',
  skipped: 'bg-surface text-fg',
  unsupported: 'bg-surface text-fg',
  unavailable: 'bg-surface text-fg',
}

/** `outcome` is null while the tool is still running. */
export function OutcomeBadge({ outcome, className }: { outcome: ToolStatus | string | null; className?: string }) {
  if (outcome === null) {
    return (
      <Badge className={cn('bg-zap text-ink', className)}>
        <span className="h-2 w-2 animate-blink rounded-full bg-ink" aria-hidden />
        running
      </Badge>
    )
  }
  return <Badge className={cn(TOOL_STYLE[outcome] ?? 'bg-surface text-fg', className)}>{outcome}</Badge>
}
