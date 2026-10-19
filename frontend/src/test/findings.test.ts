import { describe, it, expect } from 'vitest'
import { filterAndSortFindings, DEFAULT_FINDING_QUERY } from '@/lib/findings'
import type { Finding } from '@/types/api'

const sampleFindings: Finding[] = [
  {
    schema_version: 1,
    id: 'f-1',
    scan_id: 's-1',
    source_id: 'src-1',
    type: 'HTML_INJECTION_INDICATOR',
    name: 'Unescaped HTML reflection',
    severity: 'HIGH',
    source_severity: 'MEDIUM',
    confidence: 0.5,
    verified_classification: 'REFLECTED_XSS',
    url: 'http://127.0.0.1:3001/unsafe?q=test',
    method: 'GET',
    parameter: 'q',
    description: 'Reflected parameter test',
    recommendation: 'Encode output',
    status: 'confirmed',
    review_required: false,
    evidence_ids: ['e-1'],
    created_at: '2026-10-19T10:00:00Z',
  },
  {
    schema_version: 1,
    id: 'f-2',
    scan_id: 's-1',
    source_id: 'src-2',
    type: 'SQL_INJECTION_INDICATOR',
    name: 'SQL error disclosure on quote injection',
    severity: 'MEDIUM',
    source_severity: 'MEDIUM',
    confidence: 0.5,
    verified_classification: null,
    url: 'http://127.0.0.1:3001/sql/unsafe?q=test',
    method: 'GET',
    parameter: 'q',
    description: 'SQL syntax error observed',
    recommendation: 'Use bound parameters',
    status: 'potential',
    review_required: true,
    evidence_ids: ['e-2'],
    created_at: '2026-10-19T10:01:00Z',
  },
  {
    schema_version: 1,
    id: 'f-3',
    scan_id: 's-1',
    source_id: 'src-3',
    type: 'COOKIE_SECURITY',
    name: 'Cookie missing HttpOnly and SameSite',
    severity: 'LOW',
    source_severity: 'LOW',
    confidence: 0.9,
    verified_classification: null,
    url: 'http://127.0.0.1:3001/cookies/weak',
    method: 'GET',
    parameter: null,
    description: 'Cookie set insecurely',
    recommendation: 'Set HttpOnly',
    status: 'confirmed',
    review_required: false,
    evidence_ids: ['e-3'],
    created_at: '2026-10-19T10:02:00Z',
  },
]

describe('Findings filtering and sorting', () => {
  it('default sort orders by severity descending (CRITICAL -> HIGH -> MEDIUM -> LOW -> INFO)', () => {
    const res = filterAndSortFindings(sampleFindings, DEFAULT_FINDING_QUERY)
    expect(res.map((f) => f.severity)).toEqual(['HIGH', 'MEDIUM', 'LOW'])
  })

  it('filters by status', () => {
    const res = filterAndSortFindings(sampleFindings, {
      ...DEFAULT_FINDING_QUERY,
      status: 'potential',
    })
    expect(res).toHaveLength(1)
    expect(res[0].id).toBe('f-2')
  })

  it('filters by search term in URL or name', () => {
    const res = filterAndSortFindings(sampleFindings, {
      ...DEFAULT_FINDING_QUERY,
      search: 'cookie',
    })
    expect(res).toHaveLength(1)
    expect(res[0].id).toBe('f-3')
  })

  it('sorts by confidence ascending', () => {
    const res = filterAndSortFindings(sampleFindings, {
      ...DEFAULT_FINDING_QUERY,
      sortKey: 'confidence',
      sortDir: 'asc',
    })
    expect(res.map((f) => f.confidence)).toEqual([0.5, 0.5, 0.9])
  })
})
