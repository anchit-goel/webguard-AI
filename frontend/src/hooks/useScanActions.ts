import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { scansApi } from '@/api/endpoints'
import { usePageVisible } from '@/hooks/usePage'
import { isTerminal, type ActionsPage, type AgentAction, type ScanStatus } from '@/types/api'

export const ACTION_POLL_MS = 2000

export interface ScanActionsData {
  actions: AgentAction[]
  latestSequence: number
  scanStatus: ScanStatus
}

interface Store {
  scanId: string | undefined
  bySequence: Map<number, AgentAction>
  /** Highest sequence received so far. */
  last: number
}

/**
 * Where the next incremental request starts. Normally the last sequence received, but a row whose
 * `outcome` is still null was captured mid-execution and the backend fills it in later, so we
 * re-read from just before the earliest unfinished action instead of freezing it as "running".
 */
export function nextCursor(store: Pick<Store, 'bySequence' | 'last'>): number {
  let earliestPending = Infinity
  for (const a of store.bySequence.values()) {
    if (a.outcome === null && a.sequence < earliestPending) earliestPending = a.sequence
  }
  return Number.isFinite(earliestPending) ? earliestPending - 1 : store.last
}

/**
 * Incrementally polls GET /api/scans/{id}/actions?after_sequence=N.
 * - Keeps the cursor in a ref and merges results by sequence (append-only, no duplicates).
 * - Stops once the response itself reports a terminal scan status (so the final actions are loaded).
 * - Pauses while the tab is hidden and resumes (with an immediate refetch on focus) when visible.
 */
export function useScanActions(scanId: string | undefined, intervalMs = ACTION_POLL_MS) {
  const visible = usePageVisible()
  const store = useRef<Store>({ scanId, bySequence: new Map(), last: 0 })
  if (store.current.scanId !== scanId) store.current = { scanId, bySequence: new Map(), last: 0 }

  const query = useQuery<ScanActionsData>({
    queryKey: ['scan-actions', scanId],
    enabled: !!scanId,
    queryFn: async () => {
      const s = store.current
      let cursor = nextCursor(s)
      let page: ActionsPage
      // Drain every page so a long backlog (reload mid-scan) arrives in one refetch.
      do {
        page = await scansApi.actions(scanId as string, cursor)
        for (const a of page.items) {
          s.bySequence.set(a.sequence, a)
          s.last = Math.max(s.last, a.sequence)
          cursor = Math.max(cursor, a.sequence)
        }
      } while (page.items.length > 0 && page.items.length >= page.limit)
      return {
        actions: [...s.bySequence.values()].sort((a, b) => a.sequence - b.sequence),
        latestSequence: page.latest_sequence,
        scanStatus: page.scan_status,
      }
    },
    refetchInterval: (q) => {
      const status = q.state.data?.scanStatus
      if (status && isTerminal(status)) return false
      return visible ? intervalMs : false
    },
    refetchIntervalInBackground: false,
  })

  return {
    actions: query.data?.actions ?? [],
    latestSequence: query.data?.latestSequence ?? 0,
    scanStatus: query.data?.scanStatus,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}
