import type { AgentAction } from '@/types/api'

export const PHASES = ['Observe', 'Plan', 'Act', 'Analyze', 'Decide'] as const
export type Phase = (typeof PHASES)[number]

export interface ToolMeta {
  label: string
  /** Short group used for colour coding. */
  group: 'recon' | 'discovery' | 'detect' | 'verify' | 'finish' | 'other'
}

/** Registry tool names from backend/agent/registry.py plus the loop's finish action. */
export const TOOL_META: Record<string, ToolMeta> = {
  nmap_scan: { label: 'Nmap port scan', group: 'recon' },
  http_analysis: { label: 'HTTP / headers / cookies', group: 'recon' },
  tls_analysis: { label: 'TLS analysis', group: 'recon' },
  endpoint_discovery: { label: 'Endpoint discovery', group: 'discovery' },
  route_verification: { label: 'Route verification', group: 'discovery' },
  parameter_discovery: { label: 'Parameter discovery', group: 'discovery' },
  test_reflected_xss: { label: 'Reflected XSS test', group: 'detect' },
  test_sql_injection: { label: 'SQL injection test', group: 'detect' },
  verify_finding: { label: 'Finding verification', group: 'verify' },
  finish_assessment: { label: 'Finish assessment', group: 'finish' },
}

export const toolLabel = (name: string): string => TOOL_META[name]?.label ?? name
export const toolGroup = (name: string): ToolMeta['group'] => TOOL_META[name]?.group ?? 'other'

export interface PhaseView {
  phase: Phase
  text: string
  /** False while the phase has not produced output yet (e.g. the tool is still running). */
  done: boolean
}

/**
 * The API stores no explicit phase field. Each step is mapped onto the agent loop using the
 * persisted columns (backend/agent/loop.py):
 *   Observe = observation, Plan = rationale, Act = tool + arguments,
 *   Analyze = outcome/next_summary, Decide = the *next* action's rationale (or the finish note).
 */
export function actionPhases(action: AgentAction, next?: AgentAction): PhaseView[] {
  const running = action.outcome === null
  const finished = action.tool_name === 'finish_assessment'
  return [
    { phase: 'Observe', text: action.observation || 'No observation recorded.', done: true },
    { phase: 'Plan', text: action.rationale || 'No rationale recorded.', done: true },
    { phase: 'Act', text: toolLabel(action.tool_name), done: true },
    {
      phase: 'Analyze',
      text: running ? 'Tool is running…' : (action.next_summary ?? `Outcome: ${action.outcome}`),
      done: !running,
    },
    {
      phase: 'Decide',
      text: finished
        ? 'Agent concluded the assessment.'
        : next
          ? `Next: ${toolLabel(next.tool_name)}. ${next.rationale}`
          : running
            ? 'Waiting for the tool result.'
            : 'Agent is choosing the next action…',
      done: finished || !!next,
    },
  ]
}
