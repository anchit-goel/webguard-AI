import { Radar } from 'lucide-react'
import { PageHeader } from '@/components/features/PageHeader'
import { ScanTable } from '@/components/features/ScanTable'
import { ButtonLink, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useScans } from '@/hooks/queries'

export default function ScansPage() {
  const q = useScans()
  const scans = q.data?.items ?? []
  return (
    <>
      <PageHeader
        title="Scans"
        subtitle="History of your assessments. Active scans refresh automatically."
        actions={<ButtonLink to="/targets">Start from a target</ButtonLink>}
      />
      {q.isLoading && <SkeletonRows rows={4} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} title="Could not load scans" />}
      {q.isSuccess && scans.length === 0 && (
        <EmptyState
          icon={<Radar className="h-8 w-8" />}
          title="No scans yet"
          message="Pick a target and start your first authorized scan."
          action={<ButtonLink to="/targets">Go to targets</ButtonLink>}
        />
      )}
      {scans.length > 0 && (
        <>
          <ScanTable scans={scans} />
          <p className="muted mt-3 font-mono text-xs">
            {scans.length} of {q.data?.total} scans · * provisional score (incomplete assessment)
          </p>
        </>
      )}
    </>
  )
}
