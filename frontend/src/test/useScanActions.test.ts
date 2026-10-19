import { describe, expect, it } from 'vitest'
import { nextCursor } from '@/hooks/useScanActions'
import type { AgentAction } from '@/types/api'

function makeAction(sequence: number, outcome: string | null = 'success'): AgentAction {
  return {
    id: `action-${sequence}`,
    sequence,
    tool_name: 'test_tool',
    arguments: {},
    observation: 'Observed page',
    rationale: 'Checking inputs',
    outcome,
    next_summary: null,
    execution_mode: 'live',
    provider_usage: {},
    provider_latency_ms: 100,
    started_at: new Date().toISOString(),
    ended_at: outcome ? new Date().toISOString() : null,
  }
}

describe('nextCursor', () => {
  it('returns last sequence when all items have finished outcomes', () => {
    const bySequence = new Map<number, AgentAction>([
      [1, makeAction(1, 'success')],
      [2, makeAction(2, 'success')],
      [3, makeAction(3, 'error')],
    ])
    expect(nextCursor({ bySequence, last: 3 })).toBe(3)
  })

  it('rewinds cursor to earliest pending action with null outcome', () => {
    const bySequence = new Map<number, AgentAction>([
      [1, makeAction(1, 'success')],
      [2, makeAction(2, null)], // mid-execution!
      [3, makeAction(3, 'success')],
    ])
    // Earliest pending sequence is 2, so next request should start after sequence 1 (2 - 1 = 1)
    expect(nextCursor({ bySequence, last: 3 })).toBe(1)
  })

  it('handles multiple pending actions and rewinds to earliest', () => {
    const bySequence = new Map<number, AgentAction>([
      [1, makeAction(1, 'success')],
      [2, makeAction(2, null)],
      [3, makeAction(3, null)],
      [4, makeAction(4, null)],
    ])
    expect(nextCursor({ bySequence, last: 4 })).toBe(1)
  })

  it('returns 0 when store is empty', () => {
    const bySequence = new Map<number, AgentAction>()
    expect(nextCursor({ bySequence, last: 0 })).toBe(0)
  })
})
