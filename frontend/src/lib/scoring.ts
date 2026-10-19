import type { FindingStatus, Severity } from '@/types/api'

export const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']
export const SEVERITY_RANK: Record<Severity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 }

export const FINDING_STATUSES: FindingStatus[] = ['confirmed', 'potential', 'needs_review', 'informational', 'false_positive']
export const STATUS_RANK: Record<FindingStatus, number> = {
  confirmed: 0,
  potential: 1,
  needs_review: 2,
  informational: 3,
  false_positive: 4,
}

/** Hex values from the design brief; used by charts, which cannot read Tailwind classes. */
export const SEVERITY_COLOR: Record<Severity, string> = {
  CRITICAL: '#EF4444',
  HIGH: '#F97316',
  MEDIUM: '#FACC15',
  LOW: '#34D399',
  INFO: '#93C5FD',
}

/** Policy v1 (backend/services/scoring.py). Display only; the backend value is authoritative. */
export const POLICY_V1 = {
  version: 'v1',
  weights: { CRITICAL: 10, HIGH: 7, MEDIUM: 4, LOW: 1, INFO: 0 } as Record<Severity, number>,
  multipliers: { confirmed: 1, potential: 0.5, needs_review: 0.25, informational: 0, false_positive: 0 } as Record<
    FindingStatus,
    number
  >,
  pointCost: 3,
}

export interface BreakdownRow {
  id: string
  name: string
  severity: Severity
  status: FindingStatus
  weight: number
  multiplier: number
  points: number
}

export interface ScoreBreakdown {
  rows: BreakdownRow[]
  riskPoints: number
  /** 100 - 3 * points, floored at 0. No fingerprint dedup (not exposed by the API), so it can differ from the stored score. */
  estimatedScore: number
}

export function scoreBreakdown(
  findings: Array<{ id: string; name: string; severity: Severity; status: FindingStatus }>,
): ScoreBreakdown {
  const rows = findings
    .map((f) => {
      const weight = POLICY_V1.weights[f.severity] ?? 0
      const multiplier = POLICY_V1.multipliers[f.status] ?? 0
      return { id: f.id, name: f.name, severity: f.severity, status: f.status, weight, multiplier, points: weight * multiplier }
    })
    .filter((r) => r.points > 0)
    .sort((a, b) => b.points - a.points)
  const riskPoints = rows.reduce((sum, r) => sum + r.points, 0)
  return { rows, riskPoints, estimatedScore: Math.round(Math.max(0, 100 - POLICY_V1.pointCost * riskPoints) * 10) / 10 }
}

export type ScoreTone = 'good' | 'warn' | 'bad' | 'unknown'
export function scoreTone(score: number | null | undefined): ScoreTone {
  if (score === null || score === undefined) return 'unknown'
  if (score >= 80) return 'good'
  if (score >= 50) return 'warn'
  return 'bad'
}
