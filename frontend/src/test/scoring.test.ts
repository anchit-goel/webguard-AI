import { describe, expect, it } from 'vitest'
import { POLICY_V1, scoreBreakdown, scoreTone } from '@/lib/scoring'
import type { FindingStatus, Severity } from '@/types/api'

describe('scoring library', () => {
  it('defines policy v1 weights and point costs correctly', () => {
    expect(POLICY_V1.weights.CRITICAL).toBe(10)
    expect(POLICY_V1.weights.HIGH).toBe(7)
    expect(POLICY_V1.weights.MEDIUM).toBe(4)
    expect(POLICY_V1.weights.LOW).toBe(1)
    expect(POLICY_V1.weights.INFO).toBe(0)
    expect(POLICY_V1.pointCost).toBe(3)
  })

  it('computes clean score 100 with zero findings', () => {
    const res = scoreBreakdown([])
    expect(res.rows).toHaveLength(0)
    expect(res.riskPoints).toBe(0)
    expect(res.estimatedScore).toBe(100)
    expect(scoreTone(res.estimatedScore)).toBe('good')
  })

  it('calculates risk points with multipliers for confirmed and potential findings', () => {
    const findings: Array<{ id: string; name: string; severity: Severity; status: FindingStatus }> = [
      { id: '1', name: 'Reflected XSS', severity: 'HIGH', status: 'confirmed' }, // 7 * 1 = 7 pts
      { id: '2', name: 'Potential SQL Injection', severity: 'CRITICAL', status: 'potential' }, // 10 * 0.5 = 5 pts
      { id: '3', name: 'CSRF token missing', severity: 'MEDIUM', status: 'needs_review' }, // 4 * 0.25 = 1 pt
      { id: '4', name: 'Server banner leak', severity: 'LOW', status: 'informational' }, // 1 * 0 = 0 pts (excluded from rows)
      { id: '5', name: 'Debug header', severity: 'HIGH', status: 'false_positive' }, // 7 * 0 = 0 pts (excluded)
    ]

    const res = scoreBreakdown(findings)
    // 7 + 5 + 1 = 13 risk points
    expect(res.riskPoints).toBe(13)
    // 100 - (3 * 13) = 100 - 39 = 61
    expect(res.estimatedScore).toBe(61)
    expect(scoreTone(res.estimatedScore)).toBe('warn')
    expect(res.rows).toHaveLength(3)
    expect(res.rows[0].id).toBe('1')
    expect(res.rows[0].points).toBe(7)
    expect(res.rows[1].id).toBe('2')
    expect(res.rows[1].points).toBe(5)
    expect(res.rows[2].id).toBe('3')
    expect(res.rows[2].points).toBe(1)
  })

  it('floors score at 0 when risk exceeds 100 points', () => {
    const findings: Array<{ id: string; name: string; severity: Severity; status: FindingStatus }> = [
      { id: '1', name: 'Critical 1', severity: 'CRITICAL', status: 'confirmed' }, // 10 pts
      { id: '2', name: 'Critical 2', severity: 'CRITICAL', status: 'confirmed' }, // 10 pts
      { id: '3', name: 'Critical 3', severity: 'CRITICAL', status: 'confirmed' }, // 10 pts
      { id: '4', name: 'Critical 4', severity: 'CRITICAL', status: 'confirmed' }, // 10 pts
    ] // total 40 pts * 3 = 120 deduction -> 0
    const res = scoreBreakdown(findings)
    expect(res.riskPoints).toBe(40)
    expect(res.estimatedScore).toBe(0)
    expect(scoreTone(res.estimatedScore)).toBe('bad')
  })

  it('maps score tone thresholds accurately', () => {
    expect(scoreTone(100)).toBe('good')
    expect(scoreTone(80)).toBe('good')
    expect(scoreTone(79.9)).toBe('warn')
    expect(scoreTone(50)).toBe('warn')
    expect(scoreTone(49.9)).toBe('bad')
    expect(scoreTone(0)).toBe('bad')
    expect(scoreTone(null)).toBe('unknown')
    expect(scoreTone(undefined)).toBe('unknown')
  })
})
