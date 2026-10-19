import type { Finding, FindingStatus, Severity } from '@/types/api'
import { SEVERITY_RANK, STATUS_RANK } from '@/lib/scoring'

export type SortKey = 'severity' | 'status' | 'confidence' | 'type' | 'name'
export type SortDir = 'asc' | 'desc'

export interface FindingQuery {
  severity: Severity | 'ALL'
  status: FindingStatus | 'ALL'
  type: string | 'ALL'
  search: string
  sortKey: SortKey
  sortDir: SortDir
}

export const DEFAULT_FINDING_QUERY: FindingQuery = {
  severity: 'ALL',
  status: 'ALL',
  type: 'ALL',
  search: '',
  sortKey: 'severity',
  sortDir: 'desc',
}

function compare(a: Finding, b: Finding, key: SortKey): number {
  switch (key) {
    case 'severity':
      return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
    case 'status':
      // Lower rank = more trustworthy, so "desc" shows confirmed first.
      return STATUS_RANK[b.status] - STATUS_RANK[a.status]
    case 'confidence':
      return a.confidence - b.confidence
    case 'type':
      return a.type.localeCompare(b.type)
    case 'name':
      return a.name.localeCompare(b.name)
  }
}

/** Client-side filter/sort/search over the already-fetched findings of one scan. */
export function filterAndSortFindings(findings: Finding[], q: FindingQuery): Finding[] {
  const needle = q.search.trim().toLowerCase()
  const out = findings.filter((f) => {
    if (q.severity !== 'ALL' && f.severity !== q.severity) return false
    if (q.status !== 'ALL' && f.status !== q.status) return false
    if (q.type !== 'ALL' && f.type !== q.type) return false
    if (needle) {
      const hay = [f.name, f.type, f.url, f.parameter ?? '', f.description].join(' ').toLowerCase()
      if (!hay.includes(needle)) return false
    }
    return true
  })
  const dir = q.sortDir === 'asc' ? 1 : -1
  // Stable secondary key keeps ordering deterministic between renders.
  return out.sort((a, b) => dir * compare(a, b, q.sortKey) || a.id.localeCompare(b.id))
}

export function countBy<T extends string>(items: Finding[], pick: (f: Finding) => T): Record<T, number> {
  const out = {} as Record<T, number>
  for (const item of items) out[pick(item)] = (out[pick(item)] ?? 0) + 1
  return out
}
