import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SEVERITIES, SEVERITY_COLOR } from '@/lib/scoring'
import { titleCase } from '@/lib/utils'
import type { Severity } from '@/types/api'

const AXIS = { fontFamily: 'Space Mono, monospace', fontWeight: 700, fontSize: 11 }
const STROKE = 'var(--c-line)'

const TOOLTIP = {
  contentStyle: {
    border: '3px solid var(--c-line)',
    borderRadius: 0,
    background: 'var(--c-surface)',
    color: 'var(--c-fg)',
    boxShadow: '4px 4px 0 var(--c-line)',
    fontFamily: 'Space Mono, monospace',
    fontSize: 12,
    fontWeight: 700,
  },
  itemStyle: { color: 'var(--c-fg)' },
  cursor: { fill: 'rgba(124,58,237,.15)' },
}

/** Accessible summary: charts are SVG, so screen readers get a text alternative too. */
function ChartFrame({ label, summary, children, height = 240 }: { label: string; summary: string; children: React.ReactNode; height?: number }) {
  return (
    <figure aria-label={label} className="w-full">
      <div role="img" aria-label={`${label}. ${summary}`} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  )
}

export function SeverityChart({ counts }: { counts: Partial<Record<Severity, number>> }) {
  const data = SEVERITIES.filter((s) => s !== 'INFO' || counts.INFO).map((s) => ({ name: s, value: counts[s] ?? 0 }))
  const summary = data.map((d) => `${d.value} ${d.name.toLowerCase()}`).join(', ')
  return (
    <ChartFrame label="Findings by severity" summary={summary}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <XAxis dataKey="name" tick={AXIS} stroke={STROKE} strokeWidth={3} tickLine={false} />
        <YAxis allowDecimals={false} tick={AXIS} stroke={STROKE} strokeWidth={3} tickLine={false} />
        <Tooltip {...TOOLTIP} />
        <Bar dataKey="value" stroke={STROKE} strokeWidth={3} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.name} fill={SEVERITY_COLOR[d.name as Severity]} />
          ))}
        </Bar>
      </BarChart>
    </ChartFrame>
  )
}

export function TypeChart({ counts }: { counts: Record<string, number> }) {
  const data = Object.entries(counts)
    .map(([name, value]) => ({ name: titleCase(name), value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)
  const summary = data.map((d) => `${d.value} ${d.name}`).join(', ') || 'no findings'
  return (
    <ChartFrame label="Findings by type" summary={summary} height={Math.max(180, data.length * 38 + 30)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <XAxis type="number" allowDecimals={false} tick={AXIS} stroke={STROKE} strokeWidth={3} tickLine={false} />
        <YAxis type="category" dataKey="name" width={150} tick={AXIS} stroke={STROKE} strokeWidth={3} tickLine={false} />
        <Tooltip {...TOOLTIP} />
        <Bar dataKey="value" fill="#7C3AED" stroke={STROKE} strokeWidth={3} isAnimationActive={false} />
      </BarChart>
    </ChartFrame>
  )
}

const STATUS_COLOR: Record<string, string> = {
  confirmed: '#4C1D95',
  potential: '#C4B5FD',
  needs_review: '#FACC15',
  informational: '#93C5FD',
  false_positive: '#9CA3AF',
}

export function StatusChart({ counts }: { counts: Record<string, number> }) {
  const data = Object.entries(counts)
    .filter(([, v]) => v > 0)
    .map(([key, value]) => ({ key, name: titleCase(key), value }))
  const summary = data.map((d) => `${d.value} ${d.name.toLowerCase()}`).join(', ') || 'no findings'
  return (
    <ChartFrame label="Findings by status" summary={summary}>
      <PieChart>
        <Tooltip {...TOOLTIP} />
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={90} stroke={STROKE} strokeWidth={3} paddingAngle={0} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.key} fill={STATUS_COLOR[d.key] ?? '#ddd'} />
          ))}
        </Pie>
      </PieChart>
    </ChartFrame>
  )
}

export function StatusLegend({ counts }: { counts: Record<string, number> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold">
      {Object.entries(counts)
        .filter(([, v]) => v > 0)
        .map(([key, value]) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 border-2 border-line" style={{ background: STATUS_COLOR[key] }} aria-hidden />
            {titleCase(key)}: {value}
          </li>
        ))}
    </ul>
  )
}
