import { cn } from '@/lib/utils'
import { scoreTone, type ScoreTone } from '@/lib/scoring'
import type { OverallRisk } from '@/types/api'

const TONE: Record<ScoreTone, string> = {
  good: 'bg-sev-low',
  warn: 'bg-sev-medium',
  bad: 'bg-sev-critical',
  unknown: 'bg-surface',
}

const RISK_STYLE: Record<string, string> = {
  CRITICAL: 'bg-sev-critical',
  HIGH: 'bg-sev-high',
  MEDIUM: 'bg-sev-medium',
  LOW: 'bg-sev-low',
  INFO: 'bg-sev-info',
  NONE: 'bg-sev-low',
  UNKNOWN: 'bg-surface',
}

/**
 * Chunky score block: huge number plus a 10-segment meter. `score` is the backend's authoritative
 * security_score (higher = better *observed* posture). null means no application check succeeded.
 */
export function ScoreGauge({
  score,
  risk,
  provisional,
  label = 'Security score',
  className,
}: {
  score: number | null | undefined
  risk?: OverallRisk
  provisional?: boolean
  label?: string
  className?: string
}) {
  const tone = scoreTone(score)
  const filled = score === null || score === undefined ? 0 : Math.round(score / 10)
  return (
    <div className={cn('brut relative p-5 text-ink shadow-brut', TONE[tone], className)} data-testid="score-gauge" data-tone={tone}>
      {provisional && <span className="sticker absolute -right-3 -top-3 rotate-6">Provisional</span>}
      <p className="font-display text-xs font-bold uppercase tracking-widest">{label}</p>
      <p className="mt-1 flex items-baseline gap-2 font-display font-bold leading-none">
        <span className="text-7xl sm:text-8xl" aria-label={score === null || score === undefined ? 'No score available' : `${score} out of 100`}>
          {score === null || score === undefined ? '—' : Number.isInteger(score) ? score : score.toFixed(1)}
        </span>
        <span className="text-2xl">/100</span>
      </p>
      <div className="mt-4 flex gap-1" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cn('h-5 flex-1 border-3 border-line', i < filled ? 'bg-ink' : 'bg-white/70')} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        {risk && <span className={cn('brut px-2 py-0.5 font-mono font-bold', RISK_STYLE[risk])}>RISK: {risk}</span>}
        <span className="font-medium">Higher is better · observed findings only</span>
      </div>
      {score === null || score === undefined ? (
        <p className="mt-2 text-xs font-medium">No application security check has succeeded yet, so no score can be computed.</p>
      ) : score === 100 ? (
        <p className="mt-2 text-xs font-medium">100 means no scored findings were observed, not that the target is proven secure.</p>
      ) : null}
    </div>
  )
}
