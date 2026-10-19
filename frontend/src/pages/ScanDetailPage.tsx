import { ArrowLeft, Ban, Bug, Clock, FileText, Gauge, Globe, ListTree, OctagonX, Route } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { AgentTimeline } from '@/components/features/AgentTimeline'
import { EndpointsPanel } from '@/components/features/EndpointsPanel'
import { FindingDrawer } from '@/components/features/FindingDrawer'
import { FindingsTable } from '@/components/features/FindingsTable'
import { OverviewPanel } from '@/components/features/OverviewPanel'
import { PageHeader } from '@/components/features/PageHeader'
import { ReportPanel } from '@/components/features/ReportPanel'
import { Button, Card, ErrorState, Modal, ProgressBar, ScanStatusBadge, SkeletonRows, TabPanel, Tabs, type TabItem } from '@/components/ui'
import { useCancelScan, useScan, useScanFindings } from '@/hooks/queries'
import { useNow } from '@/hooks/usePage'
import { useScanActions } from '@/hooks/useScanActions'
import { toolLabel } from '@/lib/phases'
import { elapsedMs, formatDuration, shortId } from '@/lib/utils'
import { toast } from '@/store/toast'
import { isTerminal, type Scan } from '@/types/api'

const TAB_IDS = ['overview', 'findings', 'endpoints', 'trace', 'report'] as const
type TabId = (typeof TAB_IDS)[number]
const isTab = (v: string | null): v is TabId => !!v && (TAB_IDS as readonly string[]).includes(v)

function Counter({ label, value, icon: Icon }: { label: string; value: string | number; icon: typeof Clock }) {
  return (
    <div className="brut flex items-center gap-3 bg-surface px-3 py-2 shadow-brut-sm">
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <div>
        <p className="font-mono text-lg font-bold leading-none">{value}</p>
        <p className="font-display text-[10px] font-bold uppercase tracking-wider">{label}</p>
      </div>
    </div>
  )
}

const STATUS_BANNER: Partial<Record<Scan['status'], { tone: string; title: string; fallback: string }>> = {
  failed: { tone: 'bg-sev-critical text-ink', title: 'Scan failed', fallback: 'The backend recorded no failure reason.' },
  partial: {
    tone: 'bg-sev-high text-ink',
    title: 'Partial result',
    fallback: 'Useful evidence was collected, but required coverage failed, was interrupted or hit a limit.',
  },
  cancelled: { tone: 'bg-brand-soft text-ink', title: 'Scan cancelled', fallback: 'Cancelled before completion.' },
}

function ScanHeader({ scan, onCancel }: { scan: Scan; onCancel: () => void }) {
  const live = !isTerminal(scan.status)
  const now = useNow(live)
  const elapsed = elapsedMs(scan.started_at ?? undefined, scan.finished_at, now)
  const banner = STATUS_BANNER[scan.status]
  const requestLimit = scan.limits?.requests

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <ScanStatusBadge status={scan.status} className="px-3 py-1 text-sm" />
        <span className="brut bg-surface px-2 py-1 font-mono text-xs font-bold">
          stage: {scan.stage === 'queued' ? 'queued' : toolLabel(scan.stage)}
        </span>
        {live && (
          <Button
            variant="danger"
            size="sm"
            className="ml-auto"
            onClick={onCancel}
            disabled={scan.cancel_requested}
          >
            <OctagonX className="h-4 w-4" aria-hidden /> {scan.cancel_requested ? 'Cancelling…' : 'Cancel scan'}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Counter
          label={scan.status === 'queued' ? 'Waiting' : live ? 'Elapsed' : 'Duration'}
          value={scan.status === 'queued' ? '…' : formatDuration(elapsed)}
          icon={Clock}
        />
        <Counter label="Agent steps" value={scan.counts.actions} icon={ListTree} />
        <Counter label="Findings" value={scan.counts.findings} icon={Bug} />
        <Counter label="Endpoints" value={scan.counts.endpoints} icon={Route} />
      </div>

      {live && (
        <div className="space-y-2">
          <ProgressBar label="Assessment in progress" />
          <p className="font-mono text-[11px] font-bold uppercase">
            Adaptive workflow: no fabricated percentage. {requestLimit ? `Request budget ${scan.requests_used}/${requestLimit}.` : ''}
          </p>
        </div>
      )}

      {scan.cancel_requested && live && (
        <p role="status" className="brut bg-zap p-3 text-sm font-bold text-ink">
          Cancellation requested. It is checked between operations, so an operation already in flight may finish first.
        </p>
      )}

      {banner && (
        <div role="alert" className={`brut p-4 shadow-brut ${banner.tone}`}>
          <p className="flex items-center gap-2 font-display text-lg font-bold uppercase">
            <Ban className="h-5 w-5" aria-hidden /> {banner.title}
          </p>
          <p className="mt-1 break-words text-sm normal-case">
            <b>Reason:</b> {scan.finish_reason || banner.fallback}
          </p>
          {scan.coverage?.limitations && scan.coverage.limitations.length > 0 && (
            <p className="mt-1 text-xs normal-case">{scan.coverage.limitations.length} coverage limitation(s) are listed on the Overview tab.</p>
          )}
        </div>
      )}
    </div>
  )
}

export default function ScanDetailPage() {
  const { scanId } = useParams()
  const [params, setParams] = useSearchParams()
  const scanQuery = useScan(scanId)
  const scan = scanQuery.data
  const live = !!scan && !isTerminal(scan.status)
  const trace = useScanActions(scanId)
  const findings = useScanFindings(scanId, scan?.status)
  const cancel = useCancelScan(scanId ?? '')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null)

  // The landing tab is decided once, from the first status we see: live scans open on the trace.
  const defaultTab = useRef<TabId | null>(null)
  if (scan && defaultTab.current === null) defaultTab.current = isTerminal(scan.status) ? 'overview' : 'trace'
  const requested = params.get('tab')
  const tab: TabId = isTab(requested) ? requested : (defaultTab.current ?? 'overview')
  const setTab = (id: string) => setParams({ tab: id }, { replace: true })

  // Tell the user when a scan they are watching reaches a terminal state.
  const previous = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!scan) return
    if (previous.current && !isTerminal(previous.current as Scan['status']) && isTerminal(scan.status)) {
      const msg = scan.finish_reason ?? undefined
      if (scan.status === 'completed') toast.success('Scan completed', msg)
      else if (scan.status === 'cancelled') toast.info('Scan cancelled', msg)
      else toast.warning(`Scan ${scan.status}`, msg)
    }
    previous.current = scan.status
  }, [scan])

  if (scanQuery.isLoading) {
    return (
      <>
        <PageHeader title="Scan" />
        <SkeletonRows rows={4} />
      </>
    )
  }
  if (scanQuery.isError || !scan) {
    const notFound = scanQuery.error instanceof ApiError && scanQuery.error.status === 404
    return (
      <>
        <Link to="/scans" className="mb-4 inline-flex items-center gap-1 font-mono text-xs font-bold uppercase underline">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All scans
        </Link>
        <ErrorState error={scanQuery.error} title={notFound ? 'Scan not found' : 'Could not load scan'} onRetry={notFound ? undefined : () => scanQuery.refetch()} />
      </>
    )
  }

  const tabs: TabItem[] = [
    { id: 'overview', label: 'Overview', icon: <Gauge className="h-4 w-4" aria-hidden /> },
    { id: 'findings', label: 'Findings', icon: <Bug className="h-4 w-4" aria-hidden />, count: scan.counts.findings },
    { id: 'endpoints', label: 'Endpoints', icon: <Globe className="h-4 w-4" aria-hidden />, count: scan.counts.endpoints },
    { id: 'trace', label: live ? 'Live trace' : 'Agent trace', icon: <ListTree className="h-4 w-4" aria-hidden />, count: scan.counts.actions },
    { id: 'report', label: 'Report', icon: <FileText className="h-4 w-4" aria-hidden /> },
  ]

  const doCancel = async () => {
    try {
      await cancel.mutateAsync()
      toast.info('Cancellation requested', 'The agent stops between operations.')
    } catch (err) {
      toast.error('Could not cancel', err instanceof ApiError ? err.message : 'Unexpected error')
    } finally {
      setConfirmCancel(false)
    }
  }

  return (
    <>
      <Link to="/scans" className="mb-4 inline-flex items-center gap-1 font-mono text-xs font-bold uppercase underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All scans
      </Link>
      <PageHeader
        title={`Scan #${shortId(scan.id)}`}
        subtitle={<span className="break-all font-mono">{scan.scope.url}</span>}
        eyebrow={live ? 'Live monitor' : 'Assessment results'}
      />

      <Card className="mb-8">
        <ScanHeader scan={scan} onCancel={() => setConfirmCancel(true)} />
      </Card>

      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Scan sections" idPrefix="scan" />

      <TabPanel id="overview" idPrefix="scan" active={tab === 'overview'}>
        {findings.isError ? (
          <ErrorState error={findings.error} onRetry={() => findings.refetch()} title="Could not load findings for the breakdown" />
        ) : (
          <OverviewPanel scan={scan} findings={findings.data ?? []} />
        )}
      </TabPanel>

      <TabPanel id="findings" idPrefix="scan" active={tab === 'findings'}>
        {findings.isLoading && <SkeletonRows rows={4} />}
        {findings.isError && <ErrorState error={findings.error} onRetry={() => findings.refetch()} title="Could not load findings" />}
        {findings.data && <FindingsTable findings={findings.data} selectedId={selected?.id} onSelect={(f) => setSelected({ id: f.id, name: f.name })} />}
      </TabPanel>

      <TabPanel id="endpoints" idPrefix="scan" active={tab === 'endpoints'}>
        <EndpointsPanel scanId={scan.id} />
      </TabPanel>

      <TabPanel id="trace" idPrefix="scan" active={tab === 'trace'}>
        {trace.error && <ErrorState error={trace.error} onRetry={() => trace.refetch()} title="Could not load agent trace" className="mb-4" />}
        {trace.isLoading ? (
          <SkeletonRows rows={3} />
        ) : (
          <AgentTimeline actions={trace.actions} live={live} scanQueued={scan.status === 'queued'} />
        )}
      </TabPanel>

      <TabPanel id="report" idPrefix="scan" active={tab === 'report'}>
        <ReportPanel scan={scan} />
      </TabPanel>

      <FindingDrawer findingId={selected?.id ?? null} title={selected?.name} onClose={() => setSelected(null)} />

      <Modal
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this scan?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
              Keep running
            </Button>
            <Button variant="danger" loading={cancel.isPending} onClick={doCancel}>
              Cancel scan
            </Button>
          </>
        }
      >
        <p className="text-sm normal-case">
          The agent stops before its next operation. A tool that is already running may finish first, and evidence collected so far is kept.
        </p>
      </Modal>
    </>
  )
}
