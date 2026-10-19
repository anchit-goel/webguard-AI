import { Ban, SearchX } from 'lucide-react'
import { useState } from 'react'
import { Badge, EmptyState, Input, Select, SeverityBadge, StatusBadge, Table, TBody, Td, THead, Th, Tr } from '@/components/ui'
import {
  DEFAULT_FINDING_QUERY,
  filterAndSortFindings,
  type FindingQuery,
  type SortKey,
} from '@/lib/findings'
import { FINDING_STATUSES, SEVERITIES } from '@/lib/scoring'
import { cn, titleCase } from '@/lib/utils'
import type { Finding } from '@/types/api'

/** Row styling makes trust level visible at a glance: solid bar = confirmed, dashed = potential, yellow = needs review. */
const ROW_STYLE: Record<string, string> = {
  confirmed: 'border-l-[10px] border-l-brand-deep bg-brand-wash/60 text-ink dark:bg-brand/20 dark:text-fg',
  potential: 'border-l-[10px] border-dashed border-l-brand',
  needs_review: 'border-l-[10px] border-l-zap',
  informational: 'border-l-[10px] border-l-sev-info',
  false_positive: 'border-l-[10px] border-l-line opacity-60',
}

export interface FindingsTableProps {
  findings: Finding[]
  onSelect: (finding: Finding) => void
  selectedId?: string | null
}

export function FindingsTable({ findings, onSelect, selectedId }: FindingsTableProps) {
  const [query, setQuery] = useState<FindingQuery>(DEFAULT_FINDING_QUERY)
  const types = [...new Set(findings.map((f) => f.type))].sort()
  const rows = filterAndSortFindings(findings, query)
  const filtered = query.severity !== 'ALL' || query.status !== 'ALL' || query.type !== 'ALL' || query.search.trim() !== ''

  const patch = (p: Partial<FindingQuery>) => setQuery((q) => ({ ...q, ...p }))
  const sortBy = (key: SortKey) =>
    setQuery((q) => ({ ...q, sortKey: key, sortDir: q.sortKey === key && q.sortDir === 'desc' ? 'asc' : 'desc' }))
  const sortState = (key: SortKey) => (query.sortKey === key ? query.sortDir : null)

  return (
    <div className="space-y-4">
      <form role="search" aria-label="Filter findings" onSubmit={(e) => e.preventDefault()} className="brut grid gap-4 bg-brand-soft p-4 text-ink shadow-brut sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Search" type="search" placeholder="name, URL, parameter…" value={query.search} onChange={(e) => patch({ search: e.target.value })} />
        <Select label="Severity" value={query.severity} onChange={(e) => patch({ severity: e.target.value as FindingQuery['severity'] })}>
          <option value="ALL">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Select label="Status" value={query.status} onChange={(e) => patch({ status: e.target.value as FindingQuery['status'] })}>
          <option value="ALL">All statuses</option>
          {FINDING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {titleCase(s)}
            </option>
          ))}
        </Select>
        <Select label="Type" value={query.type} onChange={(e) => patch({ type: e.target.value })}>
          <option value="ALL">All types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {titleCase(t)}
            </option>
          ))}
        </Select>
      </form>

      <p className="font-mono text-xs font-bold uppercase" role="status" aria-live="polite">
        Showing {rows.length} of {findings.length} finding{findings.length === 1 ? '' : 's'}
      </p>

      {findings.length === 0 ? (
        <EmptyState
          icon={<Ban className="h-8 w-8" />}
          title="No findings recorded"
          message="An empty list does not mean the target is safe. Check the Overview tab for coverage and limitations."
        />
      ) : rows.length === 0 && filtered ? (
        <EmptyState
          icon={<SearchX className="h-8 w-8" />}
          title="Nothing matches those filters"
          action={
            <button className="underline" onClick={() => setQuery(DEFAULT_FINDING_QUERY)}>
              Clear filters
            </button>
          }
        />
      ) : (
        <Table aria-label="Findings">
          <THead>
            <tr>
              <Th sort={sortState('severity')} onSort={() => sortBy('severity')}>
                Severity
              </Th>
              <Th sort={sortState('status')} onSort={() => sortBy('status')}>
                Status
              </Th>
              <Th sort={sortState('name')} onSort={() => sortBy('name')}>
                Finding
              </Th>
              <Th>Location</Th>
              <Th sort={sortState('confidence')} onSort={() => sortBy('confidence')} className="text-right">
                Conf.
              </Th>
            </tr>
          </THead>
          <TBody>
            {rows.map((f) => (
              <Tr key={f.id} className={cn(ROW_STYLE[f.status], selectedId === f.id && 'outline outline-4 -outline-offset-4 outline-zap')} data-finding-id={f.id}>
                <Td>
                  <SeverityBadge severity={f.severity} />
                </Td>
                <Td>
                  <StatusBadge status={f.status} />
                </Td>
                <Td className="max-w-xs">
                  <button type="button" onClick={() => onSelect(f)} className="text-left font-bold underline decoration-2 underline-offset-2 hover:bg-zap hover:text-ink">
                    {f.name}
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <code className="muted text-[11px]">{f.type}</code>
                    {f.review_required && <Badge className="bg-zap py-0 text-[10px] text-ink">review</Badge>}
                  </div>
                </Td>
                <Td className="max-w-xs">
                  <code className="block break-all text-xs">
                    {f.method} {f.url}
                  </code>
                  {f.parameter && <code className="muted block text-[11px]">param: {f.parameter}</code>}
                </Td>
                <Td className="text-right font-mono text-xs">{Math.round(f.confidence * 100)}%</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  )
}
