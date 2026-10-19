import { FileText } from 'lucide-react'
import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { reportsApi } from '@/api/endpoints'
import { PageHeader } from '@/components/features/PageHeader'
import { Badge, ButtonLink, EmptyState, ErrorState, ScanStatusBadge, SkeletonRows, Table, TBody, Td, THead, Th, Tr } from '@/components/ui'
import { keys, useScans } from '@/hooks/queries'
import { formatDateTime, shortId } from '@/lib/utils'
import { isTerminal } from '@/types/api'

/** There is no global report list endpoint, so each finished scan's reports are listed individually (latest 20 scans). */
export default function ReportsPage() {
  const scans = useScans()
  const finished = (scans.data?.items ?? []).filter((s) => isTerminal(s.status)).slice(0, 20)
  const reportQueries = useQueries({
    queries: finished.map((s) => ({ queryKey: keys.reports(s.id), queryFn: () => reportsApi.list(s.id) })),
  })

  return (
    <>
      <PageHeader title="Reports" subtitle="Escaped HTML audit reports for finished scans. Generate, preview and download from the scan's Report tab." />
      {scans.isLoading && <SkeletonRows rows={3} />}
      {scans.isError && <ErrorState error={scans.error} onRetry={() => scans.refetch()} title="Could not load scans" />}
      {scans.isSuccess && finished.length === 0 && (
        <EmptyState
          icon={<FileText className="h-8 w-8" />}
          title="No finished scans yet"
          message="Reports can be generated once a scan is completed, partial, failed or cancelled."
          action={<ButtonLink to="/scans">View scans</ButtonLink>}
        />
      )}
      {finished.length > 0 && (
        <Table aria-label="Reports by scan">
          <THead>
            <tr>
              <Th>Scan</Th>
              <Th>Target</Th>
              <Th>Status</Th>
              <Th>Reports</Th>
              <Th>Latest</Th>
              <Th>
                <span className="sr-only">Open</span>
              </Th>
            </tr>
          </THead>
          <TBody>
            {finished.map((s, i) => {
              const q = reportQueries[i]
              const items = q.data?.items ?? []
              const latest = items[0]
              return (
                <Tr key={s.id}>
                  <Td className="font-mono font-bold">#{shortId(s.id)}</Td>
                  <Td className="max-w-xs break-all font-mono text-xs">{s.scope.url}</Td>
                  <Td>
                    <ScanStatusBadge status={s.status} />
                  </Td>
                  <Td className="font-mono font-bold">{q.isLoading ? '…' : q.isError ? '?' : items.length}</Td>
                  <Td className="text-xs">
                    {latest ? (
                      <>
                        {formatDateTime(latest.generated_at)} {latest.stale && <Badge className="ml-1 bg-zap text-ink">stale</Badge>}
                      </>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td>
                    <Link to={`/scans/${s.id}?tab=report`} className="font-bold underline decoration-2 underline-offset-2 hover:bg-zap hover:text-ink">
                      {items.length ? 'Open' : 'Generate'}
                    </Link>
                  </Td>
                </Tr>
              )
            })}
          </TBody>
        </Table>
      )}
    </>
  )
}
