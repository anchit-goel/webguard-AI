import { Activity, Crosshair, Plus, Radar, ShieldAlert, Target as TargetIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AddTargetModal } from '@/components/features/AddTargetModal'
import { SeverityChart, StatusChart, StatusLegend, TypeChart } from '@/components/features/Charts'
import { PageHeader } from '@/components/features/PageHeader'
import { ScoreGauge } from '@/components/features/ScoreGauge'
import { Button, ButtonLink, Card, CardTitle, EmptyState, ErrorState, ScanStatusBadge, Skeleton } from '@/components/ui'
import { useDashboard, useRecentFindings, useTargets } from '@/hooks/queries'
import { countBy } from '@/lib/findings'
import { formatDateTime, shortId } from '@/lib/utils'
import type { ScanStatus } from '@/types/api'

function Stat({ label, value, icon: Icon, tone = 'bg-surface' }: { label: string; value: number | string; icon: typeof Radar; tone?: string }) {
  return (
    <Card className={`${tone} flex items-center gap-4 p-4`}>
      <span className="brut flex h-12 w-12 shrink-0 items-center justify-center bg-zap text-ink shadow-brut-sm">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <div>
        <p className="font-mono text-3xl font-bold leading-none">{value}</p>
        <p className="mt-1 font-display text-xs font-bold uppercase tracking-wider">{label}</p>
      </div>
    </Card>
  )
}

export default function DashboardPage() {
  const dash = useDashboard()
  const targets = useTargets()
  const recentIds = useMemo(() => (dash.data?.recent_scans ?? []).map((s) => s.id), [dash.data])
  const recentFindings = useRecentFindings(recentIds)
  const [addOpen, setAddOpen] = useState(false)

  if (dash.isLoading || targets.isLoading) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="grid gap-6 lg:grid-cols-3" role="status" aria-label="Loading dashboard">
          <Skeleton className="h-64 lg:row-span-2" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-64 lg:col-span-2" />
        </div>
      </>
    )
  }
  if (dash.isError) return <ErrorState error={dash.error} onRetry={() => dash.refetch()} title="Could not load dashboard" />
  const d = dash.data!
  const totalScans = Object.values(d.scan_totals).reduce((a, b) => a + b, 0)
  const targetCount = targets.data?.total ?? 0
  const sev = d.actionable_findings_by_severity
  const actionable = Object.values(sev).reduce((a, b) => a + b, 0)
  const active = d.scan_totals.queued + d.scan_totals.running

  if (totalScans === 0 && targetCount === 0) {
    return (
      <>
        <PageHeader title="Dashboard" subtitle="Your security posture at a glance." />
        <EmptyState
          icon={<Crosshair className="h-8 w-8" />}
          title="Add your first target"
          message="WebGuard AI scans local lab applications (localhost / 127.0.0.1). Add one, authorize the scan, and watch the agent work."
          action={
            <Button size="lg" onClick={() => setAddOpen(true)}>
              <Plus className="h-5 w-5" aria-hidden /> Add target
            </Button>
          }
        />
        <AddTargetModal open={addOpen} onClose={() => setAddOpen(false)} />
      </>
    )
  }

  // Type/status breakdowns come from the recent scans' findings (the dashboard route only returns severities).
  const found = recentFindings.data ?? []
  const typeCounts = countBy(found, (f) => f.type)
  const statusCounts = countBy(found, (f) => f.status)

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Your security posture at a glance."
        actions={
          <ButtonLink to="/targets" variant="secondary">
            <TargetIcon className="h-4 w-4" aria-hidden /> Targets
          </ButtonLink>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <ScoreGauge
          score={d.average_completed_scan_score}
          label="Avg. security score"
          className="lg:row-span-2"
          provisional={false}
        />
        <div className="grid gap-6 sm:grid-cols-3 lg:col-span-2">
          <Stat label="Scans" value={totalScans} icon={Radar} />
          <Stat label="Targets" value={targetCount} icon={TargetIcon} />
          <Stat label="Actionable findings" value={actionable} icon={ShieldAlert} tone="bg-brand-soft text-ink" />
        </div>
        <Card className="lg:col-span-2">
          <CardTitle>Scans by status</CardTitle>
          <ul className="flex flex-wrap gap-3">
            {(Object.entries(d.scan_totals) as [ScanStatus, number][]).map(([status, n]) => (
              <li key={status} className="flex items-center gap-2">
                <ScanStatusBadge status={status} />
                <span className="font-mono text-lg font-bold">{n}</span>
              </li>
            ))}
          </ul>
          {active > 0 && (
            <p className="mt-3 flex items-center gap-2 text-sm font-bold">
              <Activity className="h-4 w-4 animate-blink" aria-hidden /> {active} scan{active === 1 ? '' : 's'} in progress
            </p>
          )}
          <p className="muted mt-3 text-xs normal-case">{d.aggregation_scope}</p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Actionable findings by severity</CardTitle>
          {actionable === 0 ? (
            <p className="muted py-10 text-center text-sm normal-case">No actionable findings across your scans yet.</p>
          ) : (
            <SeverityChart counts={sev} />
          )}
        </Card>
        <Card>
          <CardTitle>Findings by status</CardTitle>
          {recentFindings.isLoading ? (
            <Skeleton className="h-60" />
          ) : found.length === 0 ? (
            <p className="muted py-10 text-center text-sm normal-case">No findings in your recent scans.</p>
          ) : (
            <>
              <StatusChart counts={statusCounts} />
              <StatusLegend counts={statusCounts} />
            </>
          )}
          <p className="muted mt-3 text-xs normal-case">Based on your {recentIds.length} most recent scan(s).</p>
        </Card>
        <Card>
          <CardTitle>Findings by type</CardTitle>
          {recentFindings.isLoading ? (
            <Skeleton className="h-60" />
          ) : found.length === 0 ? (
            <p className="muted py-10 text-center text-sm normal-case">No findings in your recent scans.</p>
          ) : (
            <TypeChart counts={typeCounts} />
          )}
        </Card>
        <Card>
          <CardTitle>Recent scans</CardTitle>
          {d.recent_scans.length === 0 ? (
            <EmptyState title="No scans yet" message="Start one from a target." action={<ButtonLink to="/targets">Go to targets</ButtonLink>} className="shadow-none" />
          ) : (
            <ul className="space-y-3">
              {d.recent_scans.map((s) => (
                <li key={s.id}>
                  <Link
                    to={`/scans/${s.id}`}
                    className="brut brut-press flex flex-wrap items-center gap-x-3 gap-y-1 bg-surface p-3"
                  >
                    <ScanStatusBadge status={s.status} />
                    <span className="min-w-0 flex-1 break-all font-mono text-xs font-bold">{s.scope.url}</span>
                    <span className="font-mono text-lg font-bold" aria-label="Security score">
                      {s.security_score === null ? '—' : s.security_score}
                    </span>
                    <span className="muted w-full font-mono text-[11px]">
                      #{shortId(s.id)} · {formatDateTime(s.created_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {recentFindings.isError && <p className="mt-3 text-xs font-bold">Some breakdown data could not be loaded.</p>}
        </Card>
      </div>
    </>
  )
}
