/**
 * Types mirror backend/schemas.py and the dict builders in backend/main.py
 * (target_data, scan_data, finding_data, report_meta and the inline route payloads).
 * Nothing here is invented: fields the backend only returns through
 * `extra="allow"` are typed from the builder functions in main.py.
 */

export type ScanStatus = 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled'
export const TERMINAL_STATUSES: readonly ScanStatus[] = ['completed', 'partial', 'failed', 'cancelled']
export const isTerminal = (s: ScanStatus | undefined | null): boolean =>
  !!s && (TERMINAL_STATUSES as readonly string[]).includes(s)

export type ToolStatus = 'success' | 'partial' | 'error' | 'blocked' | 'skipped' | 'unsupported' | 'unavailable'
export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO'
export type FindingStatus = 'potential' | 'confirmed' | 'false_positive' | 'informational' | 'needs_review'
export type VerificationOutcome = 'reproduced' | 'not_reproduced' | 'confirmed' | 'not_run'
/** Scan.overall_risk: highest effective severity, NONE when no actionable findings, UNKNOWN when no check succeeded. */
export type OverallRisk = Severity | 'NONE' | 'UNKNOWN'

export interface Paged<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

// --- Auth ---------------------------------------------------------------
export interface LoginRequest {
  username: string
  password: string
}
export interface LoginResponse {
  access_token: string
  token_type: string
  expires_at: string
  user: { id: string; username: string }
}
export interface Me {
  id: string
  username: string
}

// --- Targets ------------------------------------------------------------
export interface Target {
  schema_version: number
  id: string
  submitted_url: string
  canonical_url: string
  allowed_origins: string[]
  tls_profile: string | null
  created_at: string
}
export interface TargetCreate {
  url: string
  allowed_origins?: string[]
}

// --- Scans --------------------------------------------------------------
/** Built by backend/agent/loop.py::_coverage. Empty object until the agent finishes. */
export interface ScanCoverage {
  attempted_tools?: Record<string, number>
  limitations?: string[]
  required_failed?: boolean
  supported_inputs?: number
  skipped_inputs?: number
  requests_used?: number
}
export interface Scan {
  schema_version: number
  id: string
  target_id: string
  status: ScanStatus
  stage: string
  created_at: string
  started_at: string | null
  finished_at: string | null
  finish_reason: string | null
  cancel_requested: boolean
  authorized_at: string | null
  scope: { url: string; origins: string[]; tls_profile: string | null }
  limits: Record<string, number>
  coverage: ScanCoverage
  counts: { findings: number; actions: number; endpoints: number }
  requests_used: number
  state_version: number
  security_score: number | null
  overall_risk: OverallRisk
  provisional: boolean
}
export interface ScanCreate {
  target_id: string
  authorized: boolean
}

// --- Agent actions ------------------------------------------------------
/** Tool names registered in backend/agent/registry.py, plus the finish action from loop.py. */
export type ToolName =
  | 'nmap_scan'
  | 'http_analysis'
  | 'tls_analysis'
  | 'endpoint_discovery'
  | 'route_verification'
  | 'parameter_discovery'
  | 'test_reflected_xss'
  | 'test_sql_injection'
  | 'verify_finding'
  | 'finish_assessment'

export interface AgentAction {
  id: string
  sequence: number
  observation: string
  rationale: string
  tool_name: string
  arguments: Record<string, unknown>
  /** ToolStatus once finished, `blocked` for rejected calls; null while the tool is still running. */
  outcome: string | null
  next_summary: string | null
  execution_mode: string
  provider_usage: Record<string, unknown>
  provider_latency_ms: number | null
  started_at: string
  ended_at: string | null
}
export interface ActionsPage extends Paged<AgentAction> {
  latest_sequence: number
  scan_status: ScanStatus
}

// --- Findings -----------------------------------------------------------
export interface Finding {
  schema_version: number
  id: string
  scan_id: string
  source_id: string | null
  type: string
  name: string
  /** Effective severity (after verification policy). */
  severity: Severity
  source_severity: Severity
  confidence: number
  verified_classification: string | null
  url: string
  method: string
  parameter: string | null
  description: string
  recommendation: string
  status: FindingStatus
  review_required: boolean
  evidence_ids: string[]
  created_at: string
}
export interface EvidenceItem {
  id: string
  source_tool: string
  content: Record<string, unknown>
  redactions: string[]
}
export interface RelatedAction {
  id: string
  sequence: number
  tool_name: string
  rationale: string
  outcome: string | null
}
export interface VerificationAttempt {
  id: string
  attempt: number
  tool_status: string
  outcome: VerificationOutcome | string
  previous_status: string
  proposed_status: string | null
  applied_status: string
  reason: string
  evidence_ids: string[]
  created_at: string
}
export interface FindingDetail extends Finding {
  evidence: EvidenceItem[]
  related_actions: RelatedAction[]
  verification_history: VerificationAttempt[]
}
export interface FindingFilters {
  severity?: Severity
  status?: FindingStatus
  type?: string
}

// --- Endpoints ----------------------------------------------------------
export interface EndpointRow {
  id: string
  url: string
  method: string
  source: string
  status_code: number | null
  details: Record<string, unknown>
}
export interface InputRow {
  id: string
  url: string
  parameter: string
  method: string
  source: string
  skip_reason: string | null
}
export interface EndpointsPage extends Paged<EndpointRow> {
  inputs: Paged<InputRow>
}

// --- Dashboard ----------------------------------------------------------
export interface Dashboard {
  scan_totals: Record<ScanStatus, number>
  actionable_findings_by_severity: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>
  average_completed_scan_score: number | null
  recent_scans: Scan[]
  aggregation_scope: string
}

// --- Reports ------------------------------------------------------------
export interface Report {
  schema_version: number
  id: string
  scan_id: string
  generated_at: string
  state_version: number
  format: string
  /** Free-form summary stored with the report (e.g. security_score, overall_risk, finding_count). */
  summary: Record<string, unknown>
  stale: boolean
  download_url: string
}

// --- Errors -------------------------------------------------------------
export interface ErrorEnvelope {
  error: { code: string; message: string; details?: Array<Record<string, unknown>> | null }
}
