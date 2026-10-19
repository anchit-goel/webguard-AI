/**
 * Realistic fixtures for VITE_USE_MOCKS=true. Shapes follow src/types/api.ts, which mirrors the backend.
 * The "lab" mirrors demo/xss_lab.py: /unsafe (reflected HTML), /safe, /json, /cookies/weak, /sql/unsafe, /sql/safe.
 */
import type { AgentAction, EvidenceItem, EndpointRow, Finding, InputRow, VerificationAttempt } from '@/types/api'

export const MOCK_USER = { id: '11111111-1111-4111-8111-111111111111', username: 'analyst' }
export const MOCK_PASSWORD = 'webguard-demo-pass'
export const MOCK_TOKEN = 'mock-token-0001'

export const LAB = 'http://127.0.0.1:3001'

export interface StepDef {
  tool_name: string
  arguments: Record<string, unknown>
  observation: string
  rationale: string
  outcome: 'success' | 'partial' | 'error' | 'blocked'
  next_summary: string
  /** Findings (ids from FINDINGS) that exist once this step has finished. */
  reveals: string[]
  /** Endpoint ids that exist once this step has finished. */
  endpoints: string[]
}

export const STEPS: StepDef[] = [
  {
    tool_name: 'nmap_scan',
    arguments: {},
    observation: '0 findings; 0 requests used',
    rationale: 'Nothing is known about the target yet, so start with port and service reconnaissance on the authorized origin.',
    outcome: 'success',
    next_summary: 'nmap_scan: success; 0 findings observed',
    reveals: [],
    endpoints: [],
  },
  {
    tool_name: 'http_analysis',
    arguments: {},
    observation: '0 findings; 2 requests used',
    rationale: 'A web service answers on 3001. Inspect response headers, cookies and CORS on the landing page before crawling.',
    outcome: 'success',
    next_summary: 'http_analysis: success; 3 findings observed',
    reveals: ['csp', 'server'],
    endpoints: ['root'],
  },
  {
    tool_name: 'endpoint_discovery',
    arguments: {},
    observation: '2 findings; 6 requests used',
    rationale: 'Headers are understood. Map the attack surface by crawling links and scripts to find routes and parameters.',
    outcome: 'success',
    next_summary: 'endpoint_discovery: success; 0 findings observed',
    reveals: [],
    endpoints: ['unsafe', 'safe', 'json', 'sql-unsafe', 'sql-safe', 'cookies'],
  },
  {
    tool_name: 'http_analysis',
    arguments: { endpoint_id: 'ep-cookies' },
    observation: '2 findings; 31 requests used',
    rationale: 'The crawler saw /cookies/weak. Crawling does not analyze cookie settings, so analyze that response explicitly.',
    outcome: 'success',
    next_summary: 'http_analysis: success; 1 findings observed',
    reveals: ['cookie'],
    endpoints: [],
  },
  {
    tool_name: 'parameter_discovery',
    arguments: {},
    observation: '3 findings; 33 requests used',
    rationale: 'Routes are known. Extract query parameters and form fields so injection tests target observed inputs only.',
    outcome: 'success',
    next_summary: 'parameter_discovery: success; 0 findings observed',
    reveals: [],
    endpoints: [],
  },
  {
    tool_name: 'test_reflected_xss',
    arguments: { input_id: 'in-unsafe-q' },
    observation: '3 findings; 41 requests used',
    rationale: 'Parameter q on /unsafe is a GET input observed in the crawl; test it for reflected HTML injection.',
    outcome: 'success',
    next_summary: 'test_reflected_xss: success; 1 findings observed',
    reveals: ['xss'],
    endpoints: [],
  },
  {
    tool_name: 'test_reflected_xss',
    arguments: { input_id: 'in-safe-q' },
    observation: '4 findings; 46 requests used',
    rationale: 'Compare against /safe?q, which should encode output. A clean result here is a useful negative control.',
    outcome: 'success',
    next_summary: 'test_reflected_xss: success; 0 findings observed',
    reveals: [],
    endpoints: [],
  },
  {
    tool_name: 'test_sql_injection',
    arguments: { input_id: 'in-sql-unsafe-q' },
    observation: '4 findings; 51 requests used',
    rationale: 'q on /sql/unsafe feeds a query. Compare baseline and quote-injected responses for new database errors.',
    outcome: 'success',
    next_summary: 'test_sql_injection: success; 1 findings observed',
    reveals: ['sqli', 'server-error'],
    endpoints: [],
  },
  {
    tool_name: 'verify_finding',
    arguments: { finding_id: 'xss', browser_verify: true },
    observation: '6 findings; 60 requests used',
    rationale: 'The HTML injection indicator is the highest-impact potential finding. Check whether the marker actually executes in a scoped browser.',
    outcome: 'success',
    next_summary: 'verify_finding: success; 0 findings observed',
    reveals: [],
    endpoints: [],
  },
  {
    tool_name: 'verify_finding',
    arguments: { finding_id: 'sqli', browser_verify: false },
    observation: '6 findings; 64 requests used',
    rationale: 'Recheck the SQL indicator for reproducibility. It can only ever stay potential, but reproduction raises priority for human review.',
    outcome: 'success',
    next_summary: 'verify_finding: success; 0 findings observed',
    reveals: [],
    endpoints: [],
  },
  {
    tool_name: 'finish_assessment',
    arguments: {
      summary: 'Recorded findings from executed checks.',
      coverage_explanation: 'Reconnaissance, discovery, injection tests and verification were attempted.',
    },
    observation: '6 findings; 68 requests used',
    rationale: 'All eligible reconnaissance, discovery, input tests and verifications are complete. Conclude with an honest coverage statement.',
    outcome: 'success',
    next_summary: 'Assessment finished',
    reveals: [],
    endpoints: [],
  },
]

type FindingSeed = Omit<Finding, 'scan_id' | 'id' | 'evidence_ids' | 'created_at' | 'schema_version'> & { key: string }

export const FINDING_SEEDS: FindingSeed[] = [
  {
    key: 'xss',
    source_id: 'a1b2c3d4e5f6',
    type: 'HTML_INJECTION_INDICATOR',
    name: 'Unescaped HTML reflection',
    severity: 'HIGH',
    source_severity: 'MEDIUM',
    confidence: 0.5,
    verified_classification: 'REFLECTED_XSS',
    url: `${LAB}/unsafe?q=webguard-probe`,
    method: 'GET',
    parameter: 'q',
    description:
      'The value of query parameter q is reflected into the HTML response without encoding. A harmless marker element was injected and parsed as markup. A scoped headless-browser check then confirmed JavaScript execution.',
    recommendation:
      'Encode untrusted output for the HTML context (for example with a templating engine that escapes by default), validate input, and add a restrictive Content-Security-Policy as defense in depth.',
    status: 'confirmed',
    review_required: false,
  },
  {
    key: 'sqli',
    source_id: 'b2c3d4e5f6a1',
    type: 'SQL_INJECTION_INDICATOR',
    name: 'SQL error disclosure on quote injection',
    severity: 'MEDIUM',
    source_severity: 'MEDIUM',
    confidence: 0.5,
    verified_classification: null,
    url: `${LAB}/sql/unsafe?q=widget`,
    method: 'GET',
    parameter: 'q',
    description:
      'Adding a single quote to parameter q produced a new database error message that was absent from the baseline response. This indicates the value may be concatenated into a SQL statement.',
    recommendation: 'Use parameterized queries or an ORM with bound parameters, and return generic error pages instead of database messages.',
    status: 'potential',
    review_required: true,
  },
  {
    key: 'csp',
    source_id: 'c3d4e5f6a1b2',
    type: 'MISSING_SECURITY_HEADER',
    name: 'Missing Content-Security-Policy header',
    severity: 'MEDIUM',
    source_severity: 'MEDIUM',
    confidence: 0.9,
    verified_classification: null,
    url: `${LAB}/`,
    method: 'GET',
    parameter: null,
    description: 'The landing page response does not include a Content-Security-Policy header. Header presence only was evaluated, not policy strength.',
    recommendation: "Send a Content-Security-Policy that restricts script and object sources, e.g. default-src 'self'; object-src 'none'.",
    status: 'confirmed',
    review_required: false,
  },
  {
    key: 'cookie',
    source_id: 'd4e5f6a1b2c3',
    type: 'COOKIE_SECURITY',
    name: 'Cookie missing HttpOnly and SameSite',
    severity: 'LOW',
    source_severity: 'LOW',
    confidence: 0.9,
    verified_classification: null,
    url: `${LAB}/cookies/weak`,
    method: 'GET',
    parameter: null,
    description: 'The cookie "session_demo" is set without HttpOnly and SameSite attributes, so scripts can read it and it is sent cross-site.',
    recommendation: 'Set HttpOnly, Secure (over HTTPS) and SameSite=Lax or Strict on session cookies.',
    status: 'confirmed',
    review_required: false,
  },
  {
    key: 'server-error',
    source_id: 'e5f6a1b2c3d4',
    type: 'SERVER_ERROR_REVIEW',
    name: 'Server error on malformed input',
    severity: 'MEDIUM',
    source_severity: 'MEDIUM',
    confidence: 0.35,
    verified_classification: null,
    url: `${LAB}/sql/unsafe?q=%27`,
    method: 'GET',
    parameter: 'q',
    description: 'A malformed value triggered an HTTP 500 response. A 500 alone is not proof of a vulnerability and needs manual review.',
    recommendation: 'Review server logs for the request, handle malformed input gracefully and avoid leaking stack traces.',
    status: 'needs_review',
    review_required: true,
  },
  {
    key: 'server',
    source_id: 'f6a1b2c3d4e5',
    type: 'SERVER_HEADER_DISCLOSURE',
    name: 'Server header discloses software version',
    severity: 'INFO',
    source_severity: 'INFO',
    confidence: 0.9,
    verified_classification: null,
    url: `${LAB}/`,
    method: 'GET',
    parameter: null,
    description: 'The Server response header reveals "BaseHTTP/0.6 Python/3.13". This is informational only.',
    recommendation: 'Remove or genericize the Server header to reduce fingerprinting.',
    status: 'informational',
    review_required: false,
  },
]

export const ENDPOINT_DEFS: Record<string, Omit<EndpointRow, 'id'>> = {
  root: { url: `${LAB}/`, method: 'GET', source: 'seed', status_code: 200, details: {} },
  unsafe: { url: `${LAB}/unsafe?q=test`, method: 'GET', source: 'html_link', status_code: 200, details: {} },
  safe: { url: `${LAB}/safe?q=test`, method: 'GET', source: 'html_link', status_code: 200, details: {} },
  json: { url: `${LAB}/json?q=test`, method: 'GET', source: 'html_link', status_code: 200, details: {} },
  'sql-unsafe': { url: `${LAB}/sql/unsafe?q=widget`, method: 'GET', source: 'html_link', status_code: 200, details: {} },
  'sql-safe': { url: `${LAB}/sql/safe?q=widget`, method: 'GET', source: 'html_link', status_code: 200, details: {} },
  cookies: { url: `${LAB}/cookies/weak`, method: 'GET', source: 'html_link', status_code: 200, details: {} },
}

export const INPUT_DEFS: Array<Omit<InputRow, 'id'> & { key: string }> = [
  { key: 'in-unsafe-q', url: `${LAB}/unsafe`, parameter: 'q', method: 'GET', source: 'query', skip_reason: null },
  { key: 'in-safe-q', url: `${LAB}/safe`, parameter: 'q', method: 'GET', source: 'query', skip_reason: null },
  { key: 'in-sql-unsafe-q', url: `${LAB}/sql/unsafe`, parameter: 'q', method: 'GET', source: 'html_form', skip_reason: null },
  { key: 'in-sql-safe-q', url: `${LAB}/sql/safe`, parameter: 'q', method: 'GET', source: 'html_form', skip_reason: null },
  { key: 'in-js', url: `${LAB}/`, parameter: 'search', method: 'GET', source: 'javascript', skip_reason: 'JavaScript-only parameter names do not establish a testable endpoint' },
  { key: 'in-post', url: `${LAB}/comment`, parameter: 'message', method: 'POST', source: 'html_form', skip_reason: 'POST forms are not tested in this release' },
]

export function evidenceFor(key: string): EvidenceItem[] {
  switch (key) {
    case 'xss':
      return [
        {
          id: 'ev-xss-1',
          source_tool: 'test_reflected_xss',
          redactions: [],
          content: {
            request: { method: 'GET', url: `${LAB}/unsafe?q=%3Cwebguard-probe%3E` },
            reflected: true,
            context: 'html_element',
            status_code: 200,
            // Deliberately hostile: this must render as inert text everywhere in the UI.
            response_excerpt: '<div>You searched for: <webguard-probe></webguard-probe><script>alert("xss")</script><img src=x onerror=alert(1)></div>',
          },
        },
        {
          id: 'ev-xss-2',
          source_tool: 'verify_finding',
          redactions: [],
          content: { browser: 'chromium (headless)', marker_executed: true, scope: 'single origin; subresources and redirects restricted', payload_kind: 'harmless execution marker' },
        },
      ]
    case 'sqli':
      return [
        {
          id: 'ev-sqli-1',
          source_tool: 'test_sql_injection',
          redactions: ['cookie'],
          content: {
            baseline: { status_code: 200, length: 412 },
            probe: { status_code: 500, length: 188, new_error_signature: 'sqlite3.OperationalError: unrecognized token' },
          },
        },
      ]
    default:
      return [{ id: `ev-${key}-1`, source_tool: 'http_analysis', redactions: [], content: { url: `${LAB}/`, headers_checked: ['content-security-policy', 'x-frame-options'], missing: key === 'csp' ? ['content-security-policy'] : [] } }]
  }
}

export function verificationFor(key: string): VerificationAttempt[] {
  const now = new Date().toISOString()
  if (key === 'xss')
    return [
      {
        id: 'ver-xss-1',
        attempt: 1,
        tool_status: 'success',
        outcome: 'confirmed',
        previous_status: 'potential',
        proposed_status: 'confirmed',
        applied_status: 'confirmed',
        reason: 'Execution marker ran in scoped headless Chromium; effective severity raised to HIGH and classified REFLECTED_XSS under policy v1.',
        evidence_ids: ['ev-xss-2'],
        created_at: now,
      },
    ]
  if (key === 'sqli')
    return [
      {
        id: 'ver-sqli-1',
        attempt: 1,
        tool_status: 'success',
        outcome: 'reproduced',
        previous_status: 'potential',
        proposed_status: 'potential',
        applied_status: 'potential',
        reason: 'The database error was reproduced. SQL indicators remain potential and require manual review.',
        evidence_ids: ['ev-sqli-1'],
        created_at: now,
      },
    ]
  return []
}

export function actionFromStep(scanId: string, index: number, step: StepDef, startMs: number, stepMs: number, nowMs: number): AgentAction {
  const begin = startMs + index * stepMs
  const end = begin + stepMs * 0.8
  const finished = nowMs >= end
  return {
    id: `${scanId}-a${index + 1}`,
    sequence: index + 1,
    observation: step.observation,
    rationale: step.rationale,
    tool_name: step.tool_name,
    arguments: step.arguments,
    outcome: finished ? step.outcome : null,
    next_summary: finished ? step.next_summary : null,
    execution_mode: 'live',
    provider_usage: { input_tokens: 1800 + index * 120, output_tokens: 90 + index * 4 },
    provider_latency_ms: 900 + index * 70,
    started_at: new Date(begin).toISOString(),
    ended_at: finished ? new Date(end).toISOString() : null,
  }
}
