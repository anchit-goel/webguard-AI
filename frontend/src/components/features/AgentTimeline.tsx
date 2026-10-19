import { ArrowDownToLine, ChevronDown, Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Badge, Button, CodeBlock, EmptyState, OutcomeBadge } from '@/components/ui'
import { useNow } from '@/hooks/usePage'
import { actionPhases, PHASES, toolGroup, toolLabel, type Phase } from '@/lib/phases'
import { cn, elapsedMs, formatDuration, toPrettyJson } from '@/lib/utils'
import type { AgentAction } from '@/types/api'

const GROUP_COLOR: Record<string, string> = {
  recon: 'bg-brand-soft',
  discovery: 'bg-sev-info',
  detect: 'bg-sev-high',
  verify: 'bg-sev-low',
  finish: 'bg-zap',
  other: 'bg-surface',
}

const PHASE_COLOR: Record<Phase, string> = {
  Observe: 'bg-sev-info',
  Plan: 'bg-brand-soft',
  Act: 'bg-zap',
  Analyze: 'bg-sev-low',
  Decide: 'bg-sev-high',
}

function TimelineStep({ action, next, now }: { action: AgentAction; next?: AgentAction; now: number }) {
  const phases = actionPhases(action, next)
  const running = action.outcome === null
  const duration = elapsedMs(action.started_at, action.ended_at, now)
  const hasArgs = Object.keys(action.arguments ?? {}).length > 0
  const scripted = action.execution_mode !== 'live'

  return (
    <li className="relative pl-14 sm:pl-16" data-sequence={action.sequence}>
      <span
        className={cn(
          'brut absolute left-0 top-0 flex h-11 w-11 items-center justify-center bg-brand font-mono text-lg font-bold text-white shadow-brut-sm sm:h-12 sm:w-12',
          running && 'animate-blink',
        )}
        aria-label={`Step ${action.sequence}`}
      >
        {action.sequence}
      </span>
      <article className="brut bg-surface shadow-brut" aria-label={`Step ${action.sequence}: ${toolLabel(action.tool_name)}`}>
        <header className={cn('flex flex-wrap items-center gap-2 border-b-3 border-line px-4 py-2.5 text-ink', GROUP_COLOR[toolGroup(action.tool_name)])}>
          <h3 className="mr-auto text-base leading-tight">{toolLabel(action.tool_name)}</h3>
          <code className="border-2 border-line bg-white px-1.5 text-xs">{action.tool_name}</code>
          <OutcomeBadge outcome={action.outcome} />
          <Badge className="bg-white text-ink" title="Time from tool start to completion">
            {running ? `⏱ ${formatDuration(duration)}…` : `⏱ ${formatDuration(duration)}`}
          </Badge>
          {scripted && (
            <Badge className="bg-sev-critical text-ink" title="Decision came from the scripted test provider, not a live LLM">
              {action.execution_mode.replace('_', ' ')}
            </Badge>
          )}
        </header>

        <ol className="grid gap-px bg-line p-0 md:grid-cols-5" aria-label="Agent loop for this step">
          {phases.map((p) => (
            <li key={p.phase} className={cn('flex flex-col bg-surface', !p.done && 'opacity-60')}>
              <span className={cn('border-b-2 border-line px-2 py-1 font-mono text-[11px] font-bold uppercase text-ink', PHASE_COLOR[p.phase])}>
                {PHASES.indexOf(p.phase) + 1}. {p.phase}
              </span>
              <p className="break-words px-2 py-2 text-xs leading-relaxed">{p.text}</p>
            </li>
          ))}
        </ol>

        <div className="space-y-3 border-t-3 border-line p-4">
          {hasArgs && <CodeBlock code={toPrettyJson(action.arguments)} language="json" title="arguments" maxHeight="9rem" />}
          <details className="group">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-mono text-xs font-bold uppercase underline decoration-2 underline-offset-4">
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
              Raw JSON
            </summary>
            <div className="mt-2">
              <CodeBlock code={toPrettyJson(action)} language="json" title={`action #${action.sequence}`} maxHeight="22rem" />
            </div>
          </details>
          {(action.provider_latency_ms !== null || Object.keys(action.provider_usage ?? {}).length > 0) && (
            <p className="muted font-mono text-[11px]">
              model latency {formatDuration(action.provider_latency_ms)}
              {Object.keys(action.provider_usage ?? {}).length > 0 && ` · usage ${JSON.stringify(action.provider_usage)}`}
            </p>
          )}
        </div>
      </article>
    </li>
  )
}

export interface AgentTimelineProps {
  actions: AgentAction[]
  /** True while the scan is queued/running: shows the "agent is thinking" tail and enables the live clock. */
  live: boolean
  scanQueued?: boolean
  className?: string
}

export function AgentTimeline({ actions, live, scanQueued, className }: AgentTimelineProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = useState(true)
  const now = useNow(live)

  // Follow new steps unless the user paused auto-scroll.
  useEffect(() => {
    const el = scroller.current
    if (!el || !autoScroll) return
    el.scrollTo({ top: el.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [actions.length, autoScroll, live])

  if (actions.length === 0) {
    return (
      <EmptyState
        title={scanQueued ? 'Waiting in the queue' : live ? 'Agent is warming up' : 'No agent steps recorded'}
        message={
          scanQueued
            ? 'The serial worker will pick this scan up shortly. Only one scan runs at a time.'
            : live
              ? 'The first decision has not been persisted yet. Steps appear here as they happen.'
              : 'This scan finished without recording any agent actions.'
        }
      />
    )
  }

  return (
    <div className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs font-bold uppercase">
          {actions.length} step{actions.length === 1 ? '' : 's'} · Observe → Plan → Act → Analyze → Decide
        </p>
        <Button
          size="sm"
          variant={autoScroll ? 'secondary' : 'ghost'}
          onClick={() => setAutoScroll((v) => !v)}
          aria-pressed={!autoScroll}
        >
          {autoScroll ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          {autoScroll ? 'Pause auto-scroll' : 'Resume auto-scroll'}
        </Button>
      </div>
      <div ref={scroller} className="max-h-[75dvh] overflow-y-auto overscroll-contain pb-4 pr-2" tabIndex={0} aria-label="Agent trace, scrollable">
        <ol className="relative space-y-6 before:absolute before:bottom-0 before:left-[21px] before:top-0 before:w-[3px] before:bg-line sm:before:left-6">
          {actions.map((a, i) => (
            <TimelineStep key={a.id} action={a} next={actions[i + 1]} now={now} />
          ))}
        </ol>
        {live && (
          <p className="brut mt-6 flex items-center gap-2 bg-zap px-3 py-2 font-mono text-xs font-bold uppercase text-ink" role="status">
            <ArrowDownToLine className="h-4 w-4 animate-bounce" aria-hidden />
            Agent is working… new steps stream in automatically
          </p>
        )}
      </div>
    </div>
  )
}
