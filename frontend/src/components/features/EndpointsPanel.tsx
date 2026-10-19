import { ChevronLeft, ChevronRight, Network } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Card, EmptyState, ErrorState, SkeletonRows, Table, TBody, Td, THead, Th, Tr } from '@/components/ui'
import { useEndpoints } from '@/hooks/queries'
import { cn } from '@/lib/utils'

const PAGE = 50

function statusTone(code: number | null) {
  if (code === null) return 'bg-surface text-fg'
  if (code >= 500) return 'bg-sev-critical text-ink'
  if (code >= 400) return 'bg-sev-high text-ink'
  if (code >= 300) return 'bg-sev-info text-ink'
  return 'bg-sev-low text-ink'
}

/** Endpoints and inputs share limit/offset in the API, so one pager drives both lists. */
export function EndpointsPanel({ scanId }: { scanId: string }) {
  const [offset, setOffset] = useState(0)
  const q = useEndpoints(scanId, offset)

  if (q.isLoading) return <SkeletonRows rows={5} />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} title="Could not load endpoints" />
  const data = q.data
  if (!data) return null
  if (data.total === 0 && data.inputs.total === 0) {
    return (
      <EmptyState
        icon={<Network className="h-8 w-8" />}
        title="No endpoints observed"
        message="Endpoint discovery has not recorded anything for this scan yet."
      />
    )
  }

  const maxTotal = Math.max(data.total, data.inputs.total)
  const from = offset + 1
  const to = Math.min(offset + PAGE, maxTotal)

  return (
    <div className="space-y-8">
      <section aria-labelledby="endpoints-h">
        <h3 id="endpoints-h" className="mb-3 text-lg">
          Observed endpoints <span className="font-mono text-sm">({data.total})</span>
        </h3>
        <Table aria-label="Observed endpoints">
          <THead>
            <tr>
              <Th>Method</Th>
              <Th>URL</Th>
              <Th>Source</Th>
              <Th className="text-right">HTTP</Th>
            </tr>
          </THead>
          <TBody>
            {data.items.map((e) => (
              <Tr key={e.id}>
                <Td>
                  <Badge className="bg-brand-soft text-ink">{e.method}</Badge>
                </Td>
                <Td className="max-w-md break-all font-mono text-xs">{e.url}</Td>
                <Td>
                  <code className="text-xs">{e.source}</code>
                </Td>
                <Td className="text-right">
                  <Badge className={cn(statusTone(e.status_code))}>{e.status_code ?? '—'}</Badge>
                </Td>
              </Tr>
            ))}
            {data.items.length === 0 && (
              <Tr>
                <Td colSpan={4} className="muted text-center text-sm">
                  No endpoints on this page.
                </Td>
              </Tr>
            )}
          </TBody>
        </Table>
      </section>

      <section aria-labelledby="inputs-h">
        <h3 id="inputs-h" className="mb-3 text-lg">
          Observed inputs <span className="font-mono text-sm">({data.inputs.total})</span>
        </h3>
        <Card className="mb-3 p-3 text-xs normal-case" tone="lavender">
          Only observed GET <code>query</code> / <code>html_form</code> inputs on the authorized origin are tested. JavaScript-only names and POST
          forms are skipped, with the reason shown here.
        </Card>
        <Table aria-label="Observed inputs">
          <THead>
            <tr>
              <Th>Parameter</Th>
              <Th>Method</Th>
              <Th>URL</Th>
              <Th>Source</Th>
              <Th>Tested?</Th>
            </tr>
          </THead>
          <TBody>
            {data.inputs.items.map((i) => (
              <Tr key={i.id}>
                <Td>
                  <code className="font-bold">{i.parameter}</code>
                </Td>
                <Td>
                  <Badge className="bg-brand-soft text-ink">{i.method}</Badge>
                </Td>
                <Td className="max-w-sm break-all font-mono text-xs">{i.url}</Td>
                <Td>
                  <code className="text-xs">{i.source}</code>
                </Td>
                <Td className="text-xs">
                  {i.skip_reason ? (
                    <Badge className="bg-zap text-ink" title={i.skip_reason}>
                      skipped
                    </Badge>
                  ) : (
                    <Badge className="bg-sev-low text-ink">eligible</Badge>
                  )}
                  {i.skip_reason && <span className="mt-1 block break-words normal-case">{i.skip_reason}</span>}
                </Td>
              </Tr>
            ))}
            {data.inputs.items.length === 0 && (
              <Tr>
                <Td colSpan={5} className="muted text-center text-sm">
                  No inputs on this page.
                </Td>
              </Tr>
            )}
          </TBody>
        </Table>
      </section>

      {maxTotal > PAGE && (
        <nav aria-label="Endpoint pages" className="flex items-center justify-between">
          <Button size="sm" variant="ghost" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            <ChevronLeft className="h-4 w-4" aria-hidden /> Prev
          </Button>
          <span className="font-mono text-xs font-bold">
            {from}–{to} of {maxTotal}
          </span>
          <Button size="sm" variant="ghost" disabled={offset + PAGE >= maxTotal} onClick={() => setOffset(offset + PAGE)}>
            Next <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </nav>
      )}
    </div>
  )
}
