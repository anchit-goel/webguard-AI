import { Link } from 'react-router-dom'
import { ScanStatusBadge, Table, TBody, Td, THead, Th, Tr } from '@/components/ui'
import { toolLabel } from '@/lib/phases'
import { formatDateTime, shortId } from '@/lib/utils'
import type { Scan } from '@/types/api'

export function ScanTable({ scans, showTarget = true }: { scans: Scan[]; showTarget?: boolean }) {
  return (
    <Table aria-label="Scans">
      <THead>
        <tr>
          <Th>Scan</Th>
          <Th>Status</Th>
          {showTarget && <Th>Target</Th>}
          <Th>Stage</Th>
          <Th className="text-right">Findings</Th>
          <Th className="text-right">Score</Th>
          <Th>Created</Th>
        </tr>
      </THead>
      <TBody>
        {scans.map((s) => (
          <Tr key={s.id}>
            <Td>
              <Link to={`/scans/${s.id}`} className="font-mono font-bold underline decoration-2 underline-offset-2 hover:bg-zap hover:text-ink">
                #{shortId(s.id)}
              </Link>
            </Td>
            <Td>
              <ScanStatusBadge status={s.status} />
            </Td>
            {showTarget && <Td className="max-w-xs break-all font-mono text-xs">{s.scope.url}</Td>}
            <Td className="text-xs">{s.stage === 'queued' ? 'queued' : toolLabel(s.stage)}</Td>
            <Td className="text-right font-mono font-bold">{s.counts.findings}</Td>
            <Td className="text-right font-mono font-bold">
              {s.security_score === null ? '—' : s.security_score}
              {s.provisional && s.security_score !== null && <span title="Provisional: the assessment is incomplete"> *</span>}
            </Td>
            <Td className="whitespace-nowrap text-xs">{formatDateTime(s.created_at)}</Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  )
}
