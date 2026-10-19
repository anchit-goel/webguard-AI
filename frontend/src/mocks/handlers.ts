import { delay, http, HttpResponse } from 'msw'
import { scoreBreakdown } from '@/lib/scoring'
import {
  actionFromStep,
  ENDPOINT_DEFS,
  evidenceFor,
  FINDING_SEEDS,
  INPUT_DEFS,
  MOCK_PASSWORD,
  MOCK_TOKEN,
  MOCK_USER,
  STEPS,
  verificationFor,
} from '@/mocks/fixtures'
import type { EndpointRow, Finding, FindingDetail, Report, Scan, ScanStatus, Severity, Target } from '@/types/api'

// ---- Simulation clock: one agent step every STEP_MS so the live monitor visibly streams. ----
const QUEUE_MS = 1500
const STEP_MS = 2500
const TAIL_MS = 800
const XSS_VERIFY_STEP = 8
const SQL_VERIFY_STEP = 9

interface ScanRec {
  id: string
  targetId: string
  createdMs: number
  cancelledMs?: number
  kind: 'sim' | 'failed'
}
interface ReportRec {
  meta: Report
  html: string
}

const hourAgo = Date.now() - 3_600_000
const TARGET_A: Target = {
  schema_version: 1,
  id: '22222222-2222-4222-8222-222222222222',
  submitted_url: 'http://localhost:3001/',
  canonical_url: 'http://127.0.0.1:3001/',
  allowed_origins: ['http://127.0.0.1:3001'],
  tls_profile: null,
  created_at: new Date(hourAgo - 600_000).toISOString(),
}

const db = {
  targets: [TARGET_A] as Target[],
  scans: [
    { id: '33333333-3333-4333-8333-333333333333', targetId: TARGET_A.id, createdMs: hourAgo, kind: 'sim' },
    { id: '44444444-4444-4444-8444-444444444444', targetId: TARGET_A.id, createdMs: hourAgo - 7_200_000, kind: 'failed' },
  ] as ScanRec[],
  reports: new Map<string, ReportRec[]>(),
}

let counter = 100
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`

const errorBody = (code: string, message: string, details?: unknown) => ({ error: { code, message, ...(details ? { details } : {}) } })
const fail = (status: number, code: string, message: string) => HttpResponse.json(errorBody(code, message), { status })

function authed(request: Request) {
  return request.headers.get('Authorization') === `Bearer ${MOCK_TOKEN}`
}
const unauth = () => fail(401, 'not_authenticated', 'A valid bearer session is required')

// ---- Simulated scan state -------------------------------------------------
interface Sim {
  status: ScanStatus
  stepsStarted: number
  stepsDone: number
  startMs: number
}

function simulate(rec: ScanRec, nowMs: number): Sim {
  const startMs = rec.createdMs + QUEUE_MS
  const capped = rec.cancelledMs ?? nowMs
  const runMs = capped - startMs
  if (runMs < 0) return { status: 'queued', stepsStarted: 0, stepsDone: 0, startMs }
  const total = STEPS.length
  const started = Math.min(total, Math.floor(runMs / STEP_MS) + 1)
  if (rec.cancelledMs) return { status: 'cancelled', stepsStarted: started, stepsDone: started, startMs }
  if (runMs >= total * STEP_MS + TAIL_MS) return { status: 'completed', stepsStarted: total, stepsDone: total, startMs }
  // A step counts as done once 80% of its slot has elapsed.
  const done = Math.min(total, Math.max(0, Math.floor((runMs - STEP_MS * 0.8) / STEP_MS) + 1))
  return { status: 'running', stepsStarted: started, stepsDone: done, startMs }
}

function visibleFindings(rec: ScanRec, sim: Sim): Finding[] {
  const keys = new Set<string>()
  for (let i = 0; i < sim.stepsDone; i++) STEPS[i].reveals.forEach((k) => keys.add(k))
  return FINDING_SEEDS.filter((s) => keys.has(s.key)).map((seed) => {
    const { key, ...rest } = seed
    let f: Finding = {
      schema_version: 1,
      id: `${rec.id}__${key}`,
      scan_id: rec.id,
      evidence_ids: evidenceFor(key).map((e) => e.id),
      created_at: new Date(sim.startMs).toISOString(),
      ...rest,
    }
    // Before the verification step runs, the XSS indicator is still an unverified potential MEDIUM.
    if (key === 'xss' && sim.stepsDone <= XSS_VERIFY_STEP) {
      f = { ...f, status: 'potential', severity: 'MEDIUM', verified_classification: null, review_required: true }
    }
    return f
  })
}

function visibleEndpoints(_rec: ScanRec, sim: Sim): EndpointRow[] {
  const ids: string[] = []
  for (let i = 0; i < sim.stepsDone; i++) ids.push(...STEPS[i].endpoints)
  return ids.map((id) => ({ id: `ep-${id}`, ...ENDPOINT_DEFS[id] }))
}

function scanView(rec: ScanRec, nowMs = Date.now()): Scan {
  const target = db.targets.find((t) => t.id === rec.targetId) ?? TARGET_A
  const base = {
    schema_version: 1,
    id: rec.id,
    target_id: rec.targetId,
    created_at: new Date(rec.createdMs).toISOString(),
    authorized_at: new Date(rec.createdMs).toISOString(),
    cancel_requested: !!rec.cancelledMs,
    scope: { url: target.canonical_url, origins: target.allowed_origins, tls_profile: null },
    limits: { discovery_pages: 30, route_checks: 20, inputs: 10, decisions: 60, requests: 300, requests_per_second: 5, browser_attempts: 3, retries: 1, deadline_seconds: 600 },
  }
  if (rec.kind === 'failed') {
    return {
      ...base,
      status: 'failed',
      stage: 'queued',
      started_at: new Date(rec.createdMs + 1000).toISOString(),
      finished_at: new Date(rec.createdMs + 1200).toISOString(),
      finish_reason: 'Set LLM_MODEL and LLM_API_KEY on the backend before starting a live scan',
      coverage: {},
      counts: { findings: 0, actions: 0, endpoints: 0 },
      requests_used: 0,
      state_version: 1,
      security_score: null,
      overall_risk: 'UNKNOWN',
      provisional: true,
    }
  }
  const sim = simulate(rec, nowMs)
  const findings = visibleFindings(rec, sim)
  const endpoints = visibleEndpoints(rec, sim)
  const terminal = sim.status === 'completed' || sim.status === 'cancelled'
  const breakdown = scoreBreakdown(findings.map((f) => ({ id: f.id, name: f.name, severity: f.severity, status: f.status })))
  const hasScore = sim.stepsDone >= 2
  const order: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']
  const risk = !hasScore ? 'UNKNOWN' : (order.find((s) => breakdown.rows.some((r) => r.severity === s)) ?? 'NONE')
  const attempted: Record<string, number> = {}
  for (let i = 0; i < sim.stepsDone; i++) attempted[STEPS[i].tool_name] = (attempted[STEPS[i].tool_name] ?? 0) + 1
  const runStarted = sim.status !== 'queued'
  return {
    ...base,
    status: sim.status,
    stage: sim.status === 'queued' ? 'queued' : STEPS[Math.max(0, sim.stepsStarted - 1)].tool_name,
    started_at: runStarted ? new Date(sim.startMs).toISOString() : null,
    finished_at: terminal ? new Date(sim.startMs + sim.stepsDone * STEP_MS).toISOString() : null,
    finish_reason: sim.status === 'completed' ? 'Agent finished supported coverage' : sim.status === 'cancelled' ? 'Cancellation requested' : null,
    coverage:
      sim.status === 'completed'
        ? {
            attempted_tools: attempted,
            limitations: INPUT_DEFS.filter((i) => i.skip_reason).map((i) => `Skipped ${i.method} ${i.url} ${i.parameter}: ${i.skip_reason}`),
            required_failed: false,
            supported_inputs: 4,
            skipped_inputs: 2,
            requests_used: 68,
          }
        : {},
    counts: { findings: findings.length, actions: sim.stepsStarted, endpoints: endpoints.length },
    requests_used: Math.round((sim.stepsDone / STEPS.length) * 68),
    state_version: sim.stepsDone + 1,
    security_score: hasScore ? breakdown.estimatedScore : null,
    overall_risk: risk,
    provisional: sim.status !== 'completed',
  }
}

function findScan(id: string) {
  return db.scans.find((s) => s.id === id)
}

function page<T>(items: T[], limit: number, offset: number) {
  return { items: items.slice(offset, offset + limit), total: items.length, limit, offset }
}
const num = (v: string | null, d: number) => (v !== null && Number.isFinite(Number(v)) ? Number(v) : d)
const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function buildReportHtml(scan: Scan, findings: Finding[]): string {
  const rows = findings
    .map(
      (f) =>
        `<tr><td>${esc(f.severity)}</td><td>${esc(f.status)}</td><td>${esc(f.name)}</td><td><code>${esc(f.method)} ${esc(f.url)}</code></td></tr>`,
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><title>WebGuard AI report</title><style>
body{font-family:system-ui,sans-serif;margin:2rem;color:#111}h1{border-bottom:6px solid #7C3AED}table{border-collapse:collapse;width:100%}
td,th{border:2px solid #000;padding:.4rem;text-align:left;vertical-align:top}th{background:#7C3AED;color:#fff}code{background:#EDE9FE}
.score{font-size:3rem;font-weight:800}</style></head><body>
<h1>WebGuard AI Security Assessment (mock)</h1>
<p>Target: <code>${esc(scan.scope.url)}</code> &middot; Status: ${esc(scan.status)}</p>
<p class="score">${esc(scan.security_score ?? 'n/a')}/100 &middot; risk ${esc(scan.overall_risk)}</p>
<p>Higher is better. A score of 100 does not prove safety. SQL indicators remain potential pending human review.</p>
<h2>Findings</h2><table><tr><th>Severity</th><th>Status</th><th>Finding</th><th>Request</th></tr>${rows}</table>
<h2>Captured payload (escaped)</h2><pre>${esc('<script>alert("xss")</script>')}</pre>
</body></html>`
}

// ---- Handlers -------------------------------------------------------------
export const handlers = [
  http.post('*/api/auth/login', async ({ request }) => {
    await delay(250)
    const body = (await request.json()) as { username?: string; password?: string }
    if (body.password === 'locked') return fail(429, 'login_locked', 'Invalid credentials or temporary login lock')
    if (body.username !== MOCK_USER.username || body.password !== MOCK_PASSWORD) {
      return fail(401, 'invalid_credentials', 'Invalid credentials or temporary login lock')
    }
    return HttpResponse.json({ access_token: MOCK_TOKEN, token_type: 'bearer', expires_at: new Date(Date.now() + 12 * 3_600_000).toISOString(), user: MOCK_USER })
  }),
  http.post('*/api/auth/logout', ({ request }) => (authed(request) ? HttpResponse.json({ status: 'logged_out' }) : unauth())),
  http.get('*/api/auth/me', ({ request }) => (authed(request) ? HttpResponse.json(MOCK_USER) : unauth())),

  http.get('*/api/targets', async ({ request }) => {
    if (!authed(request)) return unauth()
    const u = new URL(request.url)
    return HttpResponse.json(page([...db.targets].reverse(), num(u.searchParams.get('limit'), 50), num(u.searchParams.get('offset'), 0)))
  }),
  http.post('*/api/targets', async ({ request }) => {
    if (!authed(request)) return unauth()
    await delay(200)
    const { url } = (await request.json()) as { url: string }
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return fail(422, 'invalid_scope', 'A complete HTTP or HTTPS URL is required')
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) return fail(422, 'invalid_scope', 'Only HTTP/HTTPS URLs without user information are supported')
    if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) return fail(422, 'invalid_scope', 'Only localhost and 127.0.0.1 are supported')
    const port = parsed.port || (parsed.protocol === 'https:' ? '443' : '80')
    const canonical = `${parsed.protocol}//127.0.0.1:${port}${parsed.pathname || '/'}${parsed.search}`
    const target: Target = {
      schema_version: 1,
      id: uuid(),
      submitted_url: url,
      canonical_url: canonical,
      allowed_origins: [`${parsed.protocol}//127.0.0.1:${port}`],
      tls_profile: null,
      created_at: new Date().toISOString(),
    }
    db.targets.push(target)
    return HttpResponse.json(target, { status: 201 })
  }),
  http.get('*/api/targets/:id', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const t = db.targets.find((x) => x.id === params.id)
    return t ? HttpResponse.json(t) : fail(404, 'not_found', 'Resource not found')
  }),

  http.get('*/api/scans', async ({ request }) => {
    if (!authed(request)) return unauth()
    const u = new URL(request.url)
    const views = [...db.scans].sort((a, b) => b.createdMs - a.createdMs).map((s) => scanView(s))
    return HttpResponse.json(page(views, num(u.searchParams.get('limit'), 50), num(u.searchParams.get('offset'), 0)))
  }),
  http.post('*/api/scans', async ({ request }) => {
    if (!authed(request)) return unauth()
    await delay(200)
    const body = (await request.json()) as { target_id: string; authorized: boolean }
    if (!body.authorized) return fail(403, 'authorization_required', 'Confirm authorization for each scan')
    const target = db.targets.find((t) => t.id === body.target_id)
    if (!target) return fail(404, 'not_found', 'Resource not found')
    if (db.scans.some((s) => ['queued', 'running'].includes(scanView(s).status))) return fail(409, 'scan_active', 'Only one active scan is supported')
    const rec: ScanRec = { id: uuid(), targetId: target.id, createdMs: Date.now(), kind: 'sim' }
    db.scans.push(rec)
    return HttpResponse.json(scanView(rec), { status: 202 })
  }),
  http.get('*/api/scans/:id', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const rec = findScan(String(params.id))
    return rec ? HttpResponse.json(scanView(rec)) : fail(404, 'not_found', 'Resource not found')
  }),
  http.post('*/api/scans/:id/cancel', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const rec = findScan(String(params.id))
    if (!rec) return fail(404, 'not_found', 'Resource not found')
    if (rec.kind === 'sim' && ['queued', 'running'].includes(scanView(rec).status)) rec.cancelledMs = Date.now()
    return HttpResponse.json(scanView(rec))
  }),
  http.get('*/api/scans/:id/actions', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const rec = findScan(String(params.id))
    if (!rec) return fail(404, 'not_found', 'Resource not found')
    const u = new URL(request.url)
    const after = num(u.searchParams.get('after_sequence'), 0)
    const limit = num(u.searchParams.get('limit'), 50)
    const now = Date.now()
    const view = scanView(rec, now)
    const sim = rec.kind === 'sim' ? simulate(rec, now) : null
    // Finished scans report every revealed step as complete; running scans leave the in-flight step open.
    const clock = view.status === 'completed' || view.status === 'cancelled' ? Number.POSITIVE_INFINITY : now
    const all = sim ? STEPS.slice(0, sim.stepsStarted).map((s, i) => actionFromStep(rec.id, i, s, sim.startMs, STEP_MS, clock)) : []
    const items = all.filter((a) => a.sequence > after)
    return HttpResponse.json({ ...page(items, limit, 0), latest_sequence: all.length, scan_status: view.status })
  }),
  http.get('*/api/scans/:id/endpoints', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const rec = findScan(String(params.id))
    if (!rec) return fail(404, 'not_found', 'Resource not found')
    const u = new URL(request.url)
    const limit = num(u.searchParams.get('limit'), 50)
    const offset = num(u.searchParams.get('offset'), 0)
    const sim = rec.kind === 'sim' ? simulate(rec, Date.now()) : null
    const eps = sim ? visibleEndpoints(rec, sim) : []
    const inputsVisible = sim && sim.stepsDone >= 5 ? INPUT_DEFS.map(({ key, ...r }) => ({ id: key, ...r })) : []
    return HttpResponse.json({ ...page(eps, limit, offset), inputs: page(inputsVisible, limit, offset) })
  }),
  http.get('*/api/scans/:id/findings', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const rec = findScan(String(params.id))
    if (!rec) return fail(404, 'not_found', 'Resource not found')
    const u = new URL(request.url)
    const sim = rec.kind === 'sim' ? simulate(rec, Date.now()) : null
    let items = sim ? visibleFindings(rec, sim) : []
    const sev = u.searchParams.get('severity')
    const st = u.searchParams.get('status')
    const ty = u.searchParams.get('type')
    if (sev) items = items.filter((f) => f.severity === sev)
    if (st) items = items.filter((f) => f.status === st)
    if (ty) items = items.filter((f) => f.type === ty)
    return HttpResponse.json(page(items, num(u.searchParams.get('limit'), 50), num(u.searchParams.get('offset'), 0)))
  }),
  http.get('*/api/findings/:id', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const [scanId, key] = String(params.id).split('__')
    const rec = findScan(scanId)
    if (!rec || rec.kind !== 'sim') return fail(404, 'not_found', 'Resource not found')
    const sim = simulate(rec, Date.now())
    const finding = visibleFindings(rec, sim).find((f) => f.id === params.id)
    if (!finding) return fail(404, 'not_found', 'Resource not found')
    const verified = (key === 'xss' && sim.stepsDone > XSS_VERIFY_STEP) || (key === 'sqli' && sim.stepsDone > SQL_VERIFY_STEP)
    const detail: FindingDetail = {
      ...finding,
      evidence: evidenceFor(key).filter((e) => verified || e.id !== 'ev-xss-2'),
      verification_history: verified ? verificationFor(key) : [],
      related_actions: STEPS.map((s, i) => ({ s, i }))
        .filter(({ s }) => s.reveals.includes(key) || (s.arguments as { finding_id?: string }).finding_id === key)
        .map(({ s, i }) => ({ id: `${rec.id}-a${i + 1}`, sequence: i + 1, tool_name: s.tool_name, rationale: s.rationale, outcome: s.outcome })),
    }
    return HttpResponse.json(detail)
  }),

  http.get('*/api/dashboard', ({ request }) => {
    if (!authed(request)) return unauth()
    const views = [...db.scans].sort((a, b) => b.createdMs - a.createdMs).map((s) => scanView(s))
    const totals: Record<ScanStatus, number> = { queued: 0, running: 0, completed: 0, partial: 0, failed: 0, cancelled: 0 }
    views.forEach((v) => totals[v.status]++)
    const sev = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }
    db.scans.forEach((rec) => {
      if (rec.kind !== 'sim') return
      visibleFindings(rec, simulate(rec, Date.now())).forEach((f) => {
        if (['potential', 'confirmed', 'needs_review'].includes(f.status) && f.severity in sev) sev[f.severity as keyof typeof sev]++
      })
    })
    const scores = views.filter((v) => v.status === 'completed' && v.security_score !== null).map((v) => v.security_score as number)
    return HttpResponse.json({
      scan_totals: totals,
      actionable_findings_by_severity: sev,
      average_completed_scan_score: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      recent_scans: views.slice(0, 5),
      aggregation_scope: "Current user's scans; average includes completed scans with a score",
    })
  }),

  http.get('*/api/scans/:id/reports', ({ request, params }) => {
    if (!authed(request)) return unauth()
    const rec = findScan(String(params.id))
    if (!rec) return fail(404, 'not_found', 'Resource not found')
    const stateVersion = scanView(rec).state_version
    const items = (db.reports.get(rec.id) ?? []).map((r) => ({ ...r.meta, stale: r.meta.state_version !== stateVersion })).reverse()
    return HttpResponse.json({ items, total: items.length, limit: 100, offset: 0 })
  }),
  http.post('*/api/scans/:id/reports', async ({ request, params }) => {
    if (!authed(request)) return unauth()
    await delay(400)
    const rec = findScan(String(params.id))
    if (!rec) return fail(404, 'not_found', 'Resource not found')
    const view = scanView(rec)
    if (['queued', 'running'].includes(view.status)) return fail(409, 'scan_not_terminal', 'Report generation requires a terminal scan')
    const findings = rec.kind === 'sim' ? visibleFindings(rec, simulate(rec, Date.now())) : []
    const id = uuid()
    const meta: Report = {
      schema_version: 1,
      id,
      scan_id: rec.id,
      generated_at: new Date().toISOString(),
      state_version: view.state_version,
      format: 'html',
      summary: { security_score: view.security_score, overall_risk: view.overall_risk, finding_count: findings.length },
      stale: false,
      download_url: `/api/reports/${id}/download`,
    }
    db.reports.set(rec.id, [...(db.reports.get(rec.id) ?? []), { meta, html: buildReportHtml(view, findings) }])
    return HttpResponse.json(meta, { status: 201 })
  }),
  http.get('*/api/reports/:id/download', ({ request, params }) => {
    if (!authed(request)) return unauth()
    for (const list of db.reports.values()) {
      const hit = list.find((r) => r.meta.id === params.id)
      if (hit) return new HttpResponse(hit.html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    }
    return fail(404, 'not_found', 'Report not found')
  }),
]
