import { FlaskConical, ShieldCheck, Terminal } from 'lucide-react'
import { Badge, Card, CodeBlock, Drawer, ErrorState, SeverityBadge, SkeletonRows, StatusBadge } from '@/components/ui'
import { useFinding } from '@/hooks/queries'
import { toolLabel } from '@/lib/phases'
import { formatDateTime, toPrettyJson } from '@/lib/utils'
import type { FindingDetail } from '@/types/api'

const isSql = (f: FindingDetail) => /SQL/i.test(f.type)

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="border-b-3 border-line pb-1 text-sm">{title}</h3>
      {children}
    </section>
  )
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="muted font-mono text-[11px] font-bold uppercase">{label}</dt>
      <dd className="break-words text-sm font-bold">{children}</dd>
    </div>
  )
}

function FindingBody({ f }: { f: FindingDetail }) {
  // A verification with outcome "confirmed" is the backend's browser-execution proof for reflected XSS.
  const proof = f.verification_history.find((v) => v.outcome === 'confirmed')
  const requestContext = `${f.method} ${f.url}${f.parameter ? `\nparameter: ${f.parameter}` : ''}`

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={f.severity} />
        <StatusBadge status={f.status} />
        {f.review_required && <Badge className="bg-zap text-ink">Human review required</Badge>}
        {f.verified_classification && <Badge className="bg-brand-deep text-white">{f.verified_classification}</Badge>}
      </div>

      {proof && (
        <Card tone="purple" className="space-y-1" data-testid="browser-proof">
          <p className="flex items-center gap-2 font-display text-sm font-bold uppercase">
            <FlaskConical className="h-5 w-5" aria-hidden /> Browser-executed proof
          </p>
          <p className="text-sm normal-case">
            Attempt #{proof.attempt}: a harmless marker payload was executed in headless Chromium (scope-restricted). {proof.reason}
          </p>
        </Card>
      )}

      {isSql(f) && f.status !== 'confirmed' && (
        <Card tone="yellow" className="text-sm" data-testid="sql-note">
          <p className="font-bold">
            SQL indicators remain “potential” pending human review.
          </p>
          <p className="mt-1">
            WebGuard AI only observed database-error or server-error behaviour. Reproducing it does not confirm exploitability, and no
            data was extracted. The backend never auto-confirms or auto-dismisses this class of finding.
          </p>
        </Card>
      )}

      <dl className="grid grid-cols-2 gap-4">
        <Meta label="Confidence (heuristic)">{Math.round(f.confidence * 100)}%</Meta>
        <Meta label="Source severity">{f.source_severity}</Meta>
        <Meta label="Type">
          <code>{f.type}</code>
        </Meta>
        <Meta label="Detected">{formatDateTime(f.created_at)}</Meta>
      </dl>

      <Section title="Description">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed normal-case">{f.description || 'No description recorded.'}</p>
      </Section>

      <Section title="Request context">
        <CodeBlock code={requestContext} language="http" title="affected request" maxHeight="8rem" />
      </Section>

      <Section title={`Verification trace (${f.verification_history.length})`}>
        {f.verification_history.length === 0 ? (
          <p className="muted text-sm">No verification has been attempted for this finding.</p>
        ) : (
          <ol className="space-y-3">
            {f.verification_history.map((v) => (
              <li key={v.id} className="brut bg-brand-wash p-3 text-ink">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold">#{v.attempt}</span>
                  <Badge className="bg-white">{v.outcome}</Badge>
                  <Badge className="bg-white">tool: {v.tool_status}</Badge>
                  <span className="font-mono text-xs">
                    {v.previous_status} → <strong>{v.applied_status}</strong>
                  </span>
                </div>
                <p className="mt-2 break-words text-sm normal-case">{v.reason}</p>
                <p className="muted mt-1 font-mono text-[11px] !text-ink/70">{formatDateTime(v.created_at)}</p>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title={`Evidence (${f.evidence.length})`}>
        {f.evidence.length === 0 ? (
          <p className="muted text-sm">No evidence records are attached.</p>
        ) : (
          <div className="space-y-3">
            {f.evidence.map((e) => (
              <div key={e.id}>
                <CodeBlock code={toPrettyJson(e.content)} language="json" title={e.source_tool} maxHeight="16rem" />
                {e.redactions.length > 0 && (
                  <p className="muted mt-1 font-mono text-[11px]">Redacted fields: {e.redactions.join(', ')}</p>
                )}
              </div>
            ))}
            <p className="muted text-xs">Evidence is shown as escaped plain text and may contain hostile payloads. It is never rendered as HTML.</p>
          </div>
        )}
      </Section>

      <Section title="Remediation advice">
        <p className="brut whitespace-pre-wrap break-words bg-sev-low/30 p-3 text-sm leading-relaxed normal-case shadow-brut-sm">
          <ShieldCheck className="mr-1 inline h-4 w-4" aria-hidden />
          {f.recommendation || 'No recommendation recorded.'}
        </p>
      </Section>

      {f.related_actions.length > 0 && (
        <Section title="Related agent actions">
          <ul className="space-y-2">
            {f.related_actions.map((a) => (
              <li key={a.id} className="brut flex gap-3 bg-surface p-2.5 text-sm">
                <span className="brut flex h-7 w-7 shrink-0 items-center justify-center bg-brand font-mono text-xs font-bold text-white">{a.sequence}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-bold">
                    <Terminal className="h-3.5 w-3.5" aria-hidden /> {toolLabel(a.tool_name)}
                  </span>
                  <span className="muted block break-words text-xs normal-case">{a.rationale}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

export function FindingDrawer({ findingId, title, onClose }: { findingId: string | null; title?: string; onClose: () => void }) {
  const query = useFinding(findingId)
  return (
    <Drawer open={!!findingId} onClose={onClose} title={query.data?.name ?? title ?? 'Finding'} description={query.data?.url}>
      {query.isLoading && <SkeletonRows rows={5} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} title="Could not load finding" />}
      {query.data && <FindingBody f={query.data} />}
    </Drawer>
  )
}
