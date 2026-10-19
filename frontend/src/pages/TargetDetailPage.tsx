import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { PageHeader } from '@/components/features/PageHeader'
import { ScanTable } from '@/components/features/ScanTable'
import { StartScanButton } from '@/components/features/StartScan'
import { Card, CardTitle, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useScans, useTarget } from '@/hooks/queries'
import { formatDateTime } from '@/lib/utils'

export default function TargetDetailPage() {
  const { targetId } = useParams()
  const target = useTarget(targetId)
  const scans = useScans()

  if (target.isLoading) return <SkeletonRows rows={3} />
  if (target.isError) {
    const notFound = target.error instanceof ApiError && target.error.status === 404
    return (
      <ErrorState
        error={target.error}
        title={notFound ? 'Target not found' : 'Could not load target'}
        onRetry={notFound ? undefined : () => target.refetch()}
      />
    )
  }
  const t = target.data!
  const history = (scans.data?.items ?? []).filter((s) => s.target_id === t.id)

  return (
    <>
      <Link to="/targets" className="mb-4 inline-flex items-center gap-1 font-mono text-xs font-bold uppercase underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All targets
      </Link>
      <PageHeader title="Target" subtitle={<span className="break-all font-mono">{t.canonical_url}</span>} actions={<StartScanButton target={t} size="lg" />} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardTitle>Scope</CardTitle>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="muted font-mono text-[11px] font-bold uppercase">Canonical URL</dt>
              <dd className="break-all font-mono text-xs font-bold">{t.canonical_url}</dd>
            </div>
            <div>
              <dt className="muted font-mono text-[11px] font-bold uppercase">Submitted as</dt>
              <dd className="break-all font-mono text-xs">{t.submitted_url}</dd>
            </div>
            <div>
              <dt className="muted font-mono text-[11px] font-bold uppercase">Authorized origins</dt>
              <dd>
                <ul className="space-y-1">
                  {t.allowed_origins.map((o) => (
                    <li key={o} className="break-all font-mono text-xs">
                      {o}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
            <div>
              <dt className="muted font-mono text-[11px] font-bold uppercase">Added</dt>
              <dd>{formatDateTime(t.created_at)}</dd>
            </div>
          </dl>
        </Card>
        <section className="lg:col-span-2" aria-labelledby="history-h">
          <h2 id="history-h" className="mb-3 text-xl">
            Scan history
          </h2>
          {scans.isLoading && <SkeletonRows rows={2} />}
          {scans.isError && <ErrorState error={scans.error} onRetry={() => scans.refetch()} title="Could not load scans" />}
          {scans.isSuccess && history.length === 0 && (
            <EmptyState title="No scans for this target" message="Start a scan to see its history here." action={<StartScanButton target={t} />} />
          )}
          {history.length > 0 && <ScanTable scans={history} showTarget={false} />}
        </section>
      </div>
    </>
  )
}
