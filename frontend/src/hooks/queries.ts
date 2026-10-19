import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authApi, dashboardApi, findingsApi, reportsApi, scansApi, targetsApi } from '@/api/endpoints'
import { usePageVisible } from '@/hooks/usePage'
import { useAuthStore } from '@/store/auth'
import { isTerminal, type Finding, type FindingFilters, type Scan } from '@/types/api'

export const keys = {
  me: ['me'] as const,
  targets: ['targets'] as const,
  target: (id: string) => ['targets', id] as const,
  scans: ['scans'] as const,
  scan: (id: string) => ['scans', id] as const,
  findings: (scanId: string, f?: FindingFilters) => ['findings', scanId, f ?? {}] as const,
  finding: (id: string) => ['finding', id] as const,
  endpoints: (scanId: string, offset: number) => ['endpoints', scanId, offset] as const,
  dashboard: ['dashboard'] as const,
  dashboardFindings: (ids: string[]) => ['dashboard-findings', ids] as const,
  reports: (scanId: string) => ['reports', scanId] as const,
  reportHtml: (id: string) => ['report-html', id] as const,
}

export const SCAN_POLL_MS = 2000

// --- Auth ---------------------------------------------------------------
export function useLogin() {
  const setSession = useAuthStore((s) => s.setSession)
  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (res) => setSession(res),
  })
}

export function useLogout() {
  const qc = useQueryClient()
  const clear = useAuthStore((s) => s.clear)
  return useMutation({
    mutationFn: authApi.logout,
    // Whatever the server says, the local session must end.
    onSettled: () => {
      clear()
      qc.clear()
    },
  })
}

// --- Targets ------------------------------------------------------------
export const useTargets = () => useQuery({ queryKey: keys.targets, queryFn: () => targetsApi.list() })
export const useTarget = (id: string | undefined) =>
  useQuery({ queryKey: keys.target(id ?? ''), queryFn: () => targetsApi.get(id as string), enabled: !!id })

export function useCreateTarget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (url: string) => targetsApi.create(url),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.targets }),
  })
}

// --- Scans --------------------------------------------------------------
/** The list polls lightly while any scan is active so statuses stay fresh. */
export function useScans() {
  const visible = usePageVisible()
  return useQuery({
    queryKey: keys.scans,
    queryFn: () => scansApi.list(),
    refetchInterval: (q) =>
      visible && q.state.data?.items.some((s) => !isTerminal(s.status)) ? SCAN_POLL_MS * 2 : false,
  })
}

/** Polls ~2s while queued/running, stops on terminal states, pauses in hidden tabs. */
export function useScan(id: string | undefined) {
  const visible = usePageVisible()
  return useQuery({
    queryKey: keys.scan(id ?? ''),
    queryFn: () => scansApi.get(id as string),
    enabled: !!id,
    refetchInterval: (q) => {
      const status = q.state.data?.status
      return status && !isTerminal(status) && visible ? SCAN_POLL_MS : false
    },
  })
}

export function useCreateScan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ targetId, authorized }: { targetId: string; authorized: boolean }) => scansApi.create(targetId, authorized),
    onSuccess: (scan) => {
      qc.setQueryData(keys.scan(scan.id), scan)
      qc.invalidateQueries({ queryKey: keys.scans })
      qc.invalidateQueries({ queryKey: keys.dashboard })
    },
  })
}

export function useCancelScan(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => scansApi.cancel(id),
    onSuccess: (scan: Scan) => {
      qc.setQueryData(keys.scan(id), scan)
      qc.invalidateQueries({ queryKey: keys.scans })
    },
  })
}

// --- Findings -----------------------------------------------------------
async function fetchAllFindings(scanId: string): Promise<Finding[]> {
  const out: Finding[] = []
  let offset = 0
  for (;;) {
    const page = await scansApi.findings(scanId, {}, 100, offset)
    out.push(...page.items)
    offset += page.items.length
    if (page.items.length === 0 || offset >= page.total) return out
  }
}

/** Loads every finding of a scan (100 per page) so the table can filter/sort client-side. */
export function useScanFindings(scanId: string | undefined, scanStatus?: string) {
  const visible = usePageVisible()
  const live = scanStatus === 'queued' || scanStatus === 'running'
  return useQuery({
    queryKey: keys.findings(scanId ?? ''),
    queryFn: () => fetchAllFindings(scanId as string),
    enabled: !!scanId,
    refetchInterval: live && visible ? 5000 : false,
  })
}

export const useFinding = (id: string | null) =>
  useQuery({ queryKey: keys.finding(id ?? ''), queryFn: () => findingsApi.get(id as string), enabled: !!id })

export const useEndpoints = (scanId: string | undefined, offset: number) =>
  useQuery({
    queryKey: keys.endpoints(scanId ?? '', offset),
    queryFn: () => scansApi.endpoints(scanId as string, 50, offset),
    enabled: !!scanId,
    placeholderData: (prev) => prev,
  })

// --- Dashboard ----------------------------------------------------------
export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: dashboardApi.get })

/**
 * The dashboard route only returns severity counts, so type/status breakdowns are derived from the
 * findings of the (up to 5) recent scans it lists.
 */
export function useRecentFindings(scanIds: string[]) {
  return useQuery({
    queryKey: keys.dashboardFindings(scanIds),
    queryFn: async () => (await Promise.all(scanIds.map((id) => fetchAllFindings(id)))).flat(),
    enabled: scanIds.length > 0,
  })
}

// --- Reports ------------------------------------------------------------
export const useReports = (scanId: string | undefined) =>
  useQuery({ queryKey: keys.reports(scanId ?? ''), queryFn: () => reportsApi.list(scanId as string), enabled: !!scanId })

export function useGenerateReport(scanId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => reportsApi.generate(scanId),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.reports(scanId) }),
  })
}

/** HTML text of a stored report (authenticated fetch; the iframe renders it via srcDoc, never by URL). */
export const useReportHtml = (reportId: string | undefined) =>
  useQuery({
    queryKey: keys.reportHtml(reportId ?? ''),
    queryFn: () => reportsApi.html(reportId as string),
    enabled: !!reportId,
    staleTime: Infinity,
  })
