import { Crosshair, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AddTargetModal } from '@/components/features/AddTargetModal'
import { PageHeader } from '@/components/features/PageHeader'
import { StartScanButton } from '@/components/features/StartScan'
import { Button, ButtonLink, Card, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useTargets } from '@/hooks/queries'
import { formatDateTime, shortId } from '@/lib/utils'

export default function TargetsPage() {
  const q = useTargets()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const targets = q.data?.items ?? []

  return (
    <>
      <PageHeader
        title="Targets"
        subtitle="Authorized local applications. A new URL or scope always creates a new target."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Add target
          </Button>
        }
      />
      {q.isLoading && <SkeletonRows rows={3} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} title="Could not load targets" />}
      {q.isSuccess && targets.length === 0 && (
        <EmptyState
          icon={<Crosshair className="h-8 w-8" />}
          title="No targets yet"
          message="Add a local lab application such as http://localhost:3001/ to begin."
          action={
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Add target
            </Button>
          }
        />
      )}
      {targets.length > 0 && (
        <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {targets.map((t) => (
            <li key={t.id}>
              <Card className="flex h-full flex-col gap-3">
                <div className="min-w-0">
                  <h2 className="break-all font-mono text-base normal-case leading-snug">
                    <Link to={`/targets/${t.id}`} className="underline decoration-2 underline-offset-4 hover:bg-zap hover:text-ink">
                      {t.canonical_url}
                    </Link>
                  </h2>
                  {t.submitted_url !== t.canonical_url && (
                    <p className="muted mt-1 break-all font-mono text-[11px]">submitted as {t.submitted_url}</p>
                  )}
                </div>
                <dl className="space-y-1 text-xs">
                  <div>
                    <dt className="inline font-bold uppercase">Origins: </dt>
                    <dd className="inline break-all font-mono">{t.allowed_origins.join(', ')}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold uppercase">Added: </dt>
                    <dd className="inline">{formatDateTime(t.created_at)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold uppercase">ID: </dt>
                    <dd className="inline font-mono">{shortId(t.id)}</dd>
                  </div>
                </dl>
                <div className="mt-auto flex flex-wrap gap-2 pt-2">
                  <StartScanButton target={t} size="sm" />
                  <ButtonLink to={`/targets/${t.id}`} variant="ghost" size="sm">
                    Details
                  </ButtonLink>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AddTargetModal open={open} onClose={() => setOpen(false)} onCreated={(t) => navigate(`/targets/${t.id}`)} />
    </>
  )
}
