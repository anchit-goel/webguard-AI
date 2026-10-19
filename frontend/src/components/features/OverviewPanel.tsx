import { Card, CardTitle, ProgressBar, Table, TBody, Td, THead, Th, Tr, SeverityBadge, StatusBadge } from '@/components/ui'
import { ScoreGauge } from '@/components/features/ScoreGauge'
import { SeverityChart } from '@/components/features/Charts'
import { countBy } from '@/lib/findings'
import { POLICY_V1, scoreBreakdown, SEVERITIES } from '@/lib/scoring'
import { formatDateTime, titleCase } from '@/lib/utils'
import type { Finding, Scan, Severity } from '@/types/api'

export function OverviewPanel({ scan, findings }: { scan: Scan; findings: Finding[] }) {
  const severityCounts = countBy(findings, (f) => f.severity) as Partial<Record<Severity, number>>
  const breakdown = scoreBreakdown(findings)
  const cov = scan.coverage ?? {}
  const attempted = Object.entries(cov.attempted_tools ?? {})
  const limitations = cov.limitations ?? []
  const requestLimit = scan.limits?.requests
  const decisionLimit = scan.limits?.decisions
  const scoreDiffers = scan.security_score !== null && Math.abs(scan.security_score - breakdown.estimatedScore) > 0.05

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-1">
        <ScoreGauge score={scan.security_score} risk={scan.overall_risk} provisional={scan.provisional} />
        <Card>
          <CardTitle>Severity counts</CardTitle>
          <ul className="space-y-2">
            {SEVERITIES.map((s) => (
              <li key={s} className="flex items-center justify-between">
                <SeverityBadge severity={s} />
                <span className="font-mono text-lg font-bold">{severityCounts[s] ?? 0}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardTitle>Findings by severity</CardTitle>
          <SeverityChart counts={severityCounts} />
        </Card>

        <Card>
          <CardTitle>Score breakdown · Policy {POLICY_V1.version}</CardTitle>
          <p className="muted mb-3 text-xs normal-case">
            risk points = Σ severity weight × status multiplier · score = max(0, 100 − {POLICY_V1.pointCost} × points). Weights: CRITICAL 10, HIGH 7,
            MEDIUM 4, LOW 1, INFO 0. Multipliers: confirmed 1, potential 0.5, needs review 0.25, informational / false positive 0.
          </p>
          {breakdown.rows.length === 0 ? (
            <p className="text-sm font-bold">No scored findings. {scan.security_score === null ? 'No score because no application check succeeded.' : ''}</p>
          ) : (
            <Table aria-label="Score breakdown">
              <THead>
                <tr>
                  <Th>Finding</Th>
                  <Th>Severity</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Weight × mult.</Th>
                  <Th className="text-right">Points</Th>
                </tr>
              </THead>
              <TBody>
                {breakdown.rows.map((r) => (
                  <Tr key={r.id}>
                    <Td className="max-w-[16rem] break-words font-bold">{r.name}</Td>
                    <Td>
                      <SeverityBadge severity={r.severity} />
                    </Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td className="text-right font-mono text-xs">
                      {r.weight} × {r.multiplier}
                    </Td>
                    <Td className="text-right font-mono font-bold">{r.points}</Td>
                  </Tr>
                ))}
                <Tr className="bg-brand-soft text-ink">
                  <Td colSpan={4} className="text-right font-display font-bold uppercase">
                    Total risk points → estimated score
                  </Td>
                  <Td className="text-right font-mono font-bold">
                    {breakdown.riskPoints} → {breakdown.estimatedScore}
                  </Td>
                </Tr>
              </TBody>
            </Table>
          )}
          {scoreDiffers && (
            <p className="mt-3 text-xs font-bold normal-case" role="note">
              The server score ({scan.security_score}) differs from this estimate ({breakdown.estimatedScore}) because the backend deduplicates
              findings by fingerprint. The server value is authoritative.
            </p>
          )}
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardTitle>Coverage</CardTitle>
            {attempted.length === 0 ? (
              <p className="muted text-sm normal-case">Coverage is recorded when the agent finishes the assessment.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {attempted.map(([name, count]) => (
                  <li key={name} className="flex justify-between gap-2 border-b-2 border-dashed border-line py-1">
                    <code>{name}</code>
                    <span className="font-mono font-bold">×{count}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs">
              Supported inputs tested: <b>{cov.supported_inputs ?? '-'}</b> · skipped: <b>{cov.skipped_inputs ?? '-'}</b>
            </p>
            {limitations.length > 0 && (
              <div className="mt-3">
                <p className="font-display text-xs font-bold uppercase">Limitations ({limitations.length})</p>
                <ul className="mt-1 list-inside list-disc space-y-1 break-words text-xs normal-case">
                  {limitations.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="muted mt-3 text-xs normal-case">
              “Completed” means supported planned coverage finished. It does not mean the target is safe.
            </p>
          </Card>

          <Card>
            <CardTitle>Scope &amp; budgets</CardTitle>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="muted font-mono text-[11px] font-bold uppercase">Authorized origins</dt>
                <dd className="break-all font-mono text-xs">{scan.scope.origins.join(', ')}</dd>
              </div>
              <div>
                <dt className="muted font-mono text-[11px] font-bold uppercase">Authorized at</dt>
                <dd>{formatDateTime(scan.authorized_at)}</dd>
              </div>
              <div>
                <dt className="muted font-mono text-[11px] font-bold uppercase">Finish reason</dt>
                <dd className="break-words normal-case">{scan.finish_reason ?? '-'}</dd>
              </div>
            </dl>
            {requestLimit ? (
              <div className="mt-3">
                <p className="mb-1 font-mono text-xs font-bold">
                  Request budget {scan.requests_used}/{requestLimit}
                </p>
                <ProgressBar label="Request budget used" value={(scan.requests_used / requestLimit) * 100} />
              </div>
            ) : null}
            {decisionLimit ? (
              <div className="mt-3">
                <p className="mb-1 font-mono text-xs font-bold">
                  Agent decisions {scan.counts.actions}/{decisionLimit}
                </p>
                <ProgressBar label="Agent decision budget used" value={(scan.counts.actions / decisionLimit) * 100} />
              </div>
            ) : null}
            <details className="mt-3">
              <summary className="cursor-pointer font-mono text-xs font-bold uppercase underline">Limits snapshot</summary>
              <ul className="mt-2 space-y-0.5 font-mono text-xs">
                {Object.entries(scan.limits).map(([k, v]) => (
                  <li key={k}>
                    {titleCase(k)}: {v}
                  </li>
                ))}
              </ul>
            </details>
          </Card>
        </div>
      </div>
    </div>
  )
}
