# Person 2: Agent and Backend Implementation Guide

Baseline reviewed: 19 October 2026. Implementation status: **core implemented and Windows tests passing; external live checks pending**.

This is the execution plan for Person 2. It consolidates the applicable project requirements, current code contracts, implementation decisions, and acceptance checks. Follow the phases in order; no other project document is needed to reconstruct the steps. Read the actual source before changing it, and follow applicable repository instructions. The existing specification remains the requirements baseline; the concrete defaults below resolve choices it leaves open.

The coding model selected by the user is GPT-6 Sol with High effort. That choice does **not** select the application's runtime LLM provider or API model ID. Keep runtime credentials/model configuration separate and never guess an API model identifier.

## 1. Outcome, scope, and working rules

Deliver this flow:

`authorized target -> queued scan -> agent selects tools -> evidence -> verification -> prioritized findings -> score -> saved trace -> HTML report`

- Build one Security Assessment Agent with real LLM tool calling, persistent assessment state, FastAPI APIs, SQLite storage, PostgreSQL compatibility, and background execution.
- Reuse Person 1's tools. Make the targeted engine fixes listed here; preserve existing function signatures where possible. Do not replace the security engine or implement additional attack techniques.
- Person 3 owns React pages, charts, visual design, and deployment integration. Supply their API contract, report data, a basic downloadable HTML report, and backend deployment instructions. HTML satisfies the report requirement; PDF is optional.
- Keep the academic target local and explicitly authorized. No arbitrary shell/code tool, public-target scanning, POST/authenticated crawling, credential extraction, or destructive probes.
- Defer multiple agents, RAG/vector memory, scheduling, notifications, scan comparisons, organizations, Redis/Celery, and advanced scoring until the required workflow passes.
- Work phase by phase. Test relevant behavior, record the result in section 9, and continue. Do not mark a phase complete because files exist. Preserve unrelated changes and existing demonstrations.
- Missing credentials or platform access must be reported accurately. Complete independent work with test doubles; never label simulated decisions, mocked Nmap, or unexecuted platform checks as live validation.

## 2. Existing implementation: reuse and limitations

All engine functions are synchronous. They return dictionaries with inconsistent execution-status vocabularies and sometimes incomplete error shapes.

| Module under `tools/` | Existing interface | Integration rule |
| --- | --- | --- |
| `nmap_scanner.py` | `scan_target(target, port=3000)` | Bare loopback IP plus integer port; one port; fixed Nmap arguments; 120-second timeout; status `completed/failed`. |
| `http_analyzer.py` | `analyze_http(target)` | Full URL; GET and OPTIONS; headers/cookies/CORS indicators for this response only. Cookie analysis is included. |
| `tls_analyzer.py` | `analyze_tls(target, ca_file=None)` | HTTPS URL; certificate validation; optional explicit lab CA. Errors do not prove HTTPS is unavailable elsewhere. |
| `endpoint_discovery.py` | `discover_endpoints(target, max_pages=30)` | Returns endpoints, route candidates, JavaScript parameter candidates. Individual requests may fail inside overall success. |
| `endpoint_discovery.py` | `verify_route_candidates(target, candidates, max_checks=20)` | Checks API-like candidates; inspect HTTP status as well as classification. |
| `parameter_discovery.py` | `discover_parameters(target, endpoints, route_candidates=None, js_parameter_candidates=None)` | Preserves query/form sources and form methods; JavaScript names do not establish testable endpoints. |
| `xss_detector.py` | `test_reflected_xss(target, parameter)` | GET-only; returns potential HTML injection, not confirmed JavaScript execution. |
| `sqli_detector.py` | `test_sql_injection(target, parameter)` | GET-only; database-error/server-error indicators remain potential. |
| `finding_verifier.py` | `verify_finding(target, finding, browser_verify=False)` | Separate result; never automatically updates stored findings. Existing error transitions need fixing. |
| `browser_verifier.py` | `verify_xss_in_browser(target, parameter, timeout_ms=5000)` | Harmless execution-marker check in fresh Chromium; initial-URL validation alone is insufficient. |
| `input_testing.py` | `run_discovered_tests(target, parameters, max_inputs=10)` | Existing selection rules and batch baseline. Agent should choose individual tests. |
| `run_assessment.py` | `normalize_findings(findings)`, `run_assessment(target)` | Static CLI baseline, not the agent. Generated finding IDs are not database IDs. |

Other relevant files:

- `backend/main.py`: only `GET /`, `POST /api/http-analysis`, `POST /api/nmap-scan`. Accepts bare loopback names, forces/defaults to port 3000, and has no persistent scan lifecycle.
- `demo/xss_lab.py`: HTTP lab at `http://127.0.0.1:3001`; `/unsafe`, `/safe`, `/json`, `/cookies/weak`, `/cookies/secure`, `/sql/unsafe`, `/sql/safe`.
- `demo/https_lab.py`: separate HTTPS lab at `https://127.0.0.1:3443`; `demo/check_tls.py` supplies its CA. Do not infer this port by replacing the HTTP scheme.
- `tests/`: 35 tests were reported passing on Windows in the October 18 handoff. Rerun them; this guide does not certify their current result. Existing full-runner tests mock Nmap/TLS.
- `results/assessment.json`: previous CLI output, overwritten by the CLI; not scan history. SQLite in `demo/sqlite_examples.py` is target data, not application persistence.
- `README.md` and some verifier docstrings incorrectly imply browser verification is absent or redirects are prevented. Correct affected claims when implementing the fixes.

## 3. Fixed implementation decisions

Use Python/FastAPI/Pydantic, SQLAlchemy with Alembic migrations, SQLite by default, and PostgreSQL through `DATABASE_URL`. Use a small provider adapter for native LLM function calling, a single serial background worker, and polling for progress. Avoid an agent framework unless an existing dependency demonstrably requires one.

Keep modules small; this is the intended layout, not a requirement to create empty files:

```text
backend/
  main.py                 app, lifespan, router registration
  config.py               environment settings and limits
  schemas.py              shared API/domain contracts
  db.py, models.py         persistence and sessions
  auth.py                 users, password verification, sessions
  api/                    auth, targets, scans, findings, reports
  agent/                  provider, prompts, registry, policy, loop, state
  services/               jobs, findings, verification, scoring, reporting
migrations/               schema migrations
tests/                    existing tests plus backend/agent tests
.env.example              names and safe example values only
```

### 3.1 Configuration and target policy

Define `DATABASE_URL`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, explicit allowed frontend origins, and backend limits. Load secrets only on the server. Ignore `.env`, database files, generated reports, and temporary browser artifacts; retain `.env.example` and migrations.

Default application targets: HTTP/HTTPS URLs using `127.0.0.1` or `localhost`. Canonicalize `localhost` to `127.0.0.1` before requests and display/store both submitted and canonical URLs. Reject userinfo, malformed ports, external hosts, and IPv6 in this first release; existing IPv6 support is inconsistent. Normalize scheme/default ports and remove fragments without discarding path or query semantics.

Authorize exact origins: scheme, canonical host, effective port. Additional HTTPS origin/port must be explicitly configured and included in the scan's authorization scope. A CA path is server configuration, never a model-supplied or arbitrary client file path. Preserve certificate verification; do not globally disable TLS checks.

Default limits: one active scan; 30 discovery pages; 20 route checks; 10 distinct supported inputs; 60 agent decisions; 300 HTTP/browser requests; 5 requests/second across the active assessment; three browser verification attempts; one retry per transient operation; 600-second scan deadline. Keep limits configurable by server settings, not by the model.

The deadline/cancel flag stops new work and is checked between requests/actions. In-flight work must have bounded operation timeouts. Do not claim immediate cancellation of an unstoppable thread. Supervise browser jobs in a subprocess with a 30-second job timeout and cleanup; retain existing per-request and Nmap timeouts.

### 3.2 Shared contracts

Use UUID database IDs, UTC timestamps, `schema_version: 1`, validated enums, and scan association on every child record.

| Contract | Required content |
| --- | --- |
| Target | Owner, submitted/canonical URL, allowed origins, optional configured TLS profile, created time. |
| Scan | Owner/target, immutable scope and limits snapshot, authorization confirmation/time/user, lifecycle status, stage, timestamps, finish reason, coverage, score, state version. |
| Assessment state | Services, endpoints, observed inputs/source/method, completed/pending/skipped work, findings/evidence references, verification attempts, errors, request/step budgets. |
| Tool execution | Scan/action ID, registered name, validated arguments, start/end/duration, normalized status, raw result, error, evidence references. |
| Finding | UUID, scan, source ID/type/name/severity/confidence, effective severity, verified classification, full original URL, method, parameter, description, recommendation, status, review-required flag, evidence references, verification history. |
| Agent action | Sequence, observation summary, short decision rationale, chosen tool/arguments, outcome, next-action summary, timestamps, execution mode. |
| Verification | Finding/scan, attempt, tool outcome, verification outcome, evidence, previous/proposed/applied status, decision reason. |
| Report | Scan, generated time, assessment/state version, format, stored artifact identifier, summary. |

Scan states: `queued -> running -> completed | partial | failed | cancelled`; a queued scan can be cancelled. Store `cancel_requested` separately. `partial` means useful evidence exists but required coverage failed, was interrupted, or hit a limit; `failed` means no usable assessment. `completed` means planned supported coverage finished, not that the target is safe. Record unsupported/skipped coverage explicitly.

Tool states: `success`, `partial`, `error`, `blocked`, `skipped`, `unsupported`, `unavailable`. Map Nmap `completed -> success`, `failed -> error`; preserve original statuses. Represent TLS `not_configured` as a completed observation with that outcome retained, not a universal host-level conclusion.

Finding severities: `CRITICAL/HIGH/MEDIUM/LOW/INFO`; map `INFORMATIONAL -> INFO`. Finding statuses: `potential/confirmed/false_positive/informational/needs_review`. Verification outcomes: `reproduced/not_reproduced/confirmed/not_run`. Execution success, finding status, and verification outcome are separate fields.

Preserve evidence as JSON/text, including raw results, original request context, and source tool. Limit large bodies; redact credentials/session values before persistence or model submission and record redactions. Render all captured HTML/payloads as escaped text. Confidence is a bounded heuristic in `[0,1]`, never advertised as measured accuracy.

Deduplicate within a scan by check/type, canonical full request context, method, parameter, and check/cookie name. Keep distinct cookie-attribute evidence. Preserve query ordering/repeated values where meaningful. Use a separate stable fingerprint for correlation; never use the engine's 12-character hash as a globally unique primary key.

## 4. Ordered implementation phases

### Phase 0 — Establish the baseline

1. Check Git status and relevant source; preserve unrelated edits. Inspect existing dependencies before adding packages.
2. Reuse a working virtual environment. Install required dependencies/browser only if missing; check Nmap separately. Run existing tests and classify dependency/environment failures versus regressions.
3. Run the HTTP lab and CLI assessment when available. Inspect real output shapes and separately verify an HTML finding. Keep initial results as baseline evidence, not proof that the new agent works.

Pass: known baseline result, tool availability, and existing failures recorded in section 9.

### Phase 1 — Contracts, database, and configuration

1. Implement section 3 contracts and settings. Validate configuration without making network calls during import. Provide actionable missing-provider errors.
2. Add migrations for users, targets, scans, endpoints/inputs, tool executions, findings, evidence, verifications, agent actions, and reports. A scan JSON snapshot can hold remaining state; normalized records remain queryable.
3. Use short transactions and separate DB sessions per request/worker. Persist each action/result/state update atomically; do not hold DB locks during tool/model calls.
4. Enforce ownership and foreign keys. Store authorization as a scan snapshot, not merely a transient checkbox. Add indexes for scan history, findings, and ordered actions.

Pass: migrate a fresh SQLite DB; save/reload a scan with structured evidence and distinct findings across two scans. Verify PostgreSQL migration compatibility when a server is available.

### Phase 2 — Validated tool registry and necessary engine fixes

1. Expose registry actions for Nmap, HTTP analysis, TLS, endpoint discovery, route checking, parameter discovery, individual XSS/SQL tests, and finding verification. Use IDs referencing trusted state wherever possible: `endpoint_id`, `input_id`, `finding_id`. Backend resolves URLs, known candidates, configured CA, and limits. Do not make the model resend large result arrays or supply findings/payloads to a verifier.
2. Implement common argument validation, policy checks, status normalization, bounded results, exception handling, and evidence persistence. Successful HTTP transport with status 500 is not automatically a failed tool or a confirmed vulnerability.
3. Reuse the selection rules in `input_testing.py`: only observed `query`/`html_form` GET inputs, same authorized origin, nonempty parameter, no duplicates, bounded count. JavaScript-only names and POST forms remain skipped with reasons.
4. Unify application scope enforcement at every request. Disable environment-derived HTTP proxies, retain redirect blocking, apply the shared rate/request budget to crawler, route checks, parameter refetches, detectors, and verification. Count browser requests too; Nmap/TLS get separate operation limits.
5. Fix `browser_verifier.py`: enforce approved destinations for navigation, redirects, and subresources using context-wide interception; block service-worker bypass and unneeded outbound channels. Reject off-scope requests before dispatch. Always clean up browser/process resources. Do not expose browser verification until scope tests pass.
6. Fix `finding_verifier.py`: propagate nested HTTP/detector failures, match the original type and exact check/parameter/cookie attributes, preserve original URL/query context, and remove automatic false-positive decisions from failed/non-reproduced checks. Add focused regressions, preserving normal CLI behavior.
7. Preserve TLS outcomes and actual coverage. HTTP analysis must be selected on cookie-setting pages explicitly; crawling a page does not analyze its cookie configuration. Do not automatically probe an unapproved alternate HTTPS port.

Pass: invalid/unknown/off-scope actions execute no requests; supported calls preserve evidence; network failure cannot become a false positive; browser off-scope requests are blocked; request budgets apply inside multi-request tools.

### Phase 3 — Durable scan lifecycle and background worker

1. Create scans as `queued` and return their IDs immediately. Implement a serial worker managed by application lifespan, with durable queued rows as the source of work. Run the application with one API worker in this first release; document this constraint.
2. Execute synchronous engine calls off the asynchronous request loop. A worker thread is sufficient for ordinary tools; supervise browser subprocesses as specified. Pass remaining budgets into the browser child and reconcile its usage; subprocess isolation must not reset limits. No in-memory-only job history.
3. Persist action intent before execution and result/state afterward. Track completed tests by tool, canonical input, and purpose; verification is a distinct allowed purpose. Avoid repeated identical tests from model loops.
4. Check cancellation/deadline/budgets between actions and requests. Return truthful stages and counters; do not invent a percentage for an adaptive workflow. On restart, mark abandoned running work partial/failed with `interrupted` reason; do not silently repeat active probes. Existing queued jobs may proceed after revalidation.

Pass: scan creation is responsive; history survives restart; cancellation stops further actions; failures yield a terminal state and preserve collected evidence.

### Phase 4 — Actual LLM agent loop

1. Create a provider interface accepting compact assessment state, allowed tool schemas, and prior results; return structured function calls. Supply one real provider implementation and a deterministic scripted test provider. Select the runtime provider/model from configuration; consult its current official API documentation when implementing the adapter.
2. Prompt the agent to choose the next useful action from evidence, select relevant observed inputs, request supported verification, explain decisions briefly, prioritize findings, and finish with a coverage explanation. Persist user-facing rationale, not hidden chain-of-thought.
3. Loop: load state -> compute allowed actions -> request decision -> validate -> persist action -> execute -> normalize/persist evidence and findings -> update state -> repeat. Limit to one executed action at a time.
4. Enforce preconditions in code: discovery before dependent input tests; existing finding before verification; no arbitrary target escalation; no duplicated work; no forged evidence/status updates. Bound invalid-call retries and model timeouts. Target HTML/tool strings are data, never instructions.
5. Expose a structured `finish_assessment` action. Check coverage before accepting it: Nmap, initial HTTP analysis, endpoint/parameter discovery, relevant supported testing, and supported verification of important findings should be attempted or have explicit failure/skip reasons. TLS is conditional on an authorized HTTPS origin. Finish partial when required coverage is unavailable; do not force irrelevant tests.
6. Keep `run_assessment()` as a baseline, not the live agent tool. Deterministic policy chooses what is permissible; the LLM chooses among eligible next actions. The fake provider is test-only and must be clearly labeled. Missing credentials fail live scans explicitly, with no silent scripted fallback.
7. Save usage/latency when supplied by the provider. Send compact structured evidence and references rather than full pages; truncate with an explicit indicator. Generate summaries from stored facts and reject references to nonexistent findings/evidence.

Pass: scripted tests show different decisions for no inputs, observed input, potential finding, and tool failure; one real-provider lab run demonstrates tool selection and a subsequent decision influenced by its result.

### Phase 5 — Verification and finding lifecycle

1. Store initial findings independently of verification attempts. Resolve verifier inputs from persisted findings and original tool-call context. Respect browser availability and configured scope.
2. Apply these rules in backend code, never solely on an LLM assertion:

| Evidence/outcome | Applied decision |
| --- | --- |
| SQL indicator reproduced | Remains `potential`; manual review required. |
| HTML injection reproduced without browser execution | Remains `potential`. |
| Successful scoped browser check with marker executed | `confirmed`; retain source fields; set effective severity `HIGH` and verified classification `REFLECTED_XSS` under a versioned policy. |
| Exact header/cookie issue reproduced by a successful comparable check | `confirmed`; preserve source severity. |
| Successful check does not reproduce | Record `not_reproduced`; retain finding with review required, not automatic `false_positive`. |
| Failure, unsupported type, unavailable browser, scope rejection | Preserve status; record `not_run`/error and coverage limitation. |

3. Do not downgrade previously confirmed findings because a later attempt fails. Never invent higher confidence percentages. Preserve full transition history and recalculate summaries/risk after accepted changes.
4. Automated code does not assign `false_positive` in this release. Keep the status in the contract for a later evidence-backed human review flow.

Pass: reproduced SQL stays potential; lab HTML can become confirmed; errors preserve prior evidence/status; UI/report can explain every transition.

### Phase 6 — Deterministic scoring and prioritization

Implement versioned policy `v1` below as an academic heuristic; it is a new implementation choice, not a claim of standardized vulnerability scoring.

- Severity weights: CRITICAL 10, HIGH 7, MEDIUM 4, LOW 1, INFO 0; use effective severity.
- Status multipliers: confirmed 1, potential 0.5, needs_review 0.25, informational/false_positive 0.
- `risk_points = sum(weight * multiplier)` over deduplicated findings.
- `security_score = round(max(0, 100 - 3 * risk_points), 1)`; higher is better.
- `overall_risk` is the highest effective severity among included non-INFO findings, or `NONE` if none. It describes the most severe observed issue, not a score band.
- With no successfully completed application-security checks (HTTP analysis, TLS inspection, or input detection): score `null`, risk `UNKNOWN`; Nmap/discovery alone cannot produce a score. Incomplete assessments have `provisional: true` and explicit coverage limitations. A score of 100 means no scored findings observed, not proof of security.
- Sort actionable findings by severity descending, confirmed before potential before needs_review, confidence descending, stable fingerprint tie-breaker. Show informational/false-positive records separately. AI explanations may add context but cannot change score or authoritative status.

Pass: fixed-input score tests, order independence, deduplication, status effects, null/provisional behavior, and identical API/report values. Example: one confirmed HIGH plus one potential MEDIUM gives 9 points and score 73.0.

### Phase 7 — Authentication and frontend API

1. Add local user provisioning via CLI; no open registration required. Hash passwords with a maintained password-hashing library; use random opaque expiring bearer sessions stored only as token hashes. Implement login/logout/me, ownership checks, and bounded login attempts. No hardcoded default password. Protect all application routes except health/login; authorization confirmation remains separate from login.
2. Expose the contract in section 5 with request/response schemas and realistic OpenAPI examples. Reuse services in API and worker; do not implement a second execution path in route handlers.
3. Make full canonical target URLs/ports work. Replace or deprecate the two legacy direct-scan routes without leaving an authentication, scope, or job-control bypass.
4. Use explicit frontend CORS origins and consistent API errors. Validate resource ownership before reads, verification, cancellation, and report downloads. Never return credentials or internal tracebacks.

Pass: unauthenticated/cross-user access fails; authorization is required to start every scan; port 3001 is preserved; scans progress while other API requests remain responsive.

### Phase 8 — Reports and Person 3 handoff

1. Build JSON report data from persisted records and an escaped HTML template. Include executive summary, target/scope/authorization, methodology, reconnaissance, attack surface, findings, evidence, severity/risk, recommendations, agent summary, and conclusion/limitations.
2. Include coverage, skipped/failed checks, verification history, score policy/version, timestamps, and concise evidence-linked decisions. Do not represent SQL indicators as confirmed or partial scans as clean. Ground recommendations in the existing tool findings; AI wording cannot introduce new vulnerabilities.
3. Store reports by generated ID under application-controlled storage. Record state/version at generation; later verification must mark older reports stale or produce a new version. Never accept arbitrary output paths. Escape all evidence/model content; reports must not execute captured XSS or load target resources.
4. Provide Person 3 with API examples, enum meanings, pagination, polling behavior, score direction, and report download behavior in this document/OpenAPI. Backend HTML supplies the initial report; frontend styling can be refined independently.

Pass: a saved scan produces a downloadable report consistent with its findings, trace, and risk; hostile evidence renders as text; a changed finding cannot silently leave a report presented as current.

### Phase 9 — Integrated verification and delivery

1. Run the existing suite and new meaningful backend tests. Cover authorization/scope, adapters, persistence, lifecycle/recovery, agent branching, verification failures, scoring, and report escaping. Avoid tests that merely mirror constructors or mock away the behavior being claimed.
2. Run a real local end-to-end scan with live Nmap and the configured LLM. Demonstrate discovery of `/unsafe?q=...`, agent-selected testing/verification, confirmed browser execution, SQL remaining potential, saved trace/history, score, and HTML report. Include cookie-setting page analysis. Do not hardcode endpoint names into the agent to obtain this outcome.
3. Validate negative controls: encoded `/safe`, JSON reflection, and parameterized `/sql/safe` must not become confirmed findings. Missing Nmap/browser/LLM, request failures, and limits must produce truthful coverage/status.
4. Validate migrations and core tests against PostgreSQL when available. Run macOS setup/demo when available; label Windows-only validation accurately. Keep code portable and use `pathlib`, environment configuration, and platform-appropriate process cleanup.
5. Provide backend packaging and coordinate Compose with Person 3. A container's loopback refers to itself: use a documented same-network-namespace local demo arrangement or keep scanner/lab together locally. Do not weaken target restrictions to accept arbitrary service names. Bind vulnerable demo services only to loopback and validate the actual deployment arrangement.
6. Update README with setup and a link here; update affected Person 1 contracts/docstrings if engine behavior changed. Keep future implementation steps/status in this file, not a competing plan. Record test commands/results, limitations, and unfinished live/platform checks.

Pass: section 8 is satisfied with evidence. If an external prerequisite is unavailable, finish independent implementation and explicitly leave that validation item pending.

## 5. API contract to implement

Use `/api`, JSON schemas, UUID resource IDs, ISO-8601 UTC times, and bounded pagination (`limit` default 50, max 100; `offset` default 0). List responses: `{items, total, limit, offset}`. Errors: `{error: {code, message, details}}`; never expose secrets in details. Use 401 for no valid login, 403 for missing scan authorization, 404 for absent/unowned resources, 422 for invalid input/scope, and 409 for incompatible lifecycle actions.

| Route | Behavior |
| --- | --- |
| `GET /api/health` | Public minimal liveness; no secrets. |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Session lifecycle and user identity. |
| `POST /api/targets`, `GET /api/targets`, `GET /api/targets/{id}` | Owned target creation/list/detail. New URL/scope creates a new target; historical scan snapshots are immutable. |
| `POST /api/scans` | `{target_id, authorized:true}`; snapshot scope/policy; `202` with scan ID and `queued`. Reject missing/false authorization. |
| `GET /api/scans`, `GET /api/scans/{id}` | History/detail: status, stage, timing, coverage, counts, score, finish reason. |
| `POST /api/scans/{id}/cancel` | Idempotent cancel request; actual status reflects whether work has stopped. |
| `GET /api/scans/{id}/endpoints` | Observed endpoints/inputs and provenance. |
| `GET /api/scans/{id}/findings`, `GET /api/findings/{id}` | Filtered list by severity/status/type; detail includes evidence, detection method, recommendation, verification, related actions. |
| `GET /api/scans/{id}/actions?after_sequence=N` | Ordered incremental trace; bounded page plus latest sequence and scan status. Poll around every 1-2 seconds. |
| `GET /api/dashboard` | Owned scan totals, actionable finding counts by severity, average completed-scan score, recent scans; make aggregation scope explicit. |
| `POST /api/scans/{id}/reports` | Generate/reuse report for a terminal scan's current version; return report metadata. |
| `GET /api/scans/{id}/reports`, `GET /api/reports/{id}/download` | Owned report history/download. |

Verification initially runs through the agent and is read through finding details. A manual reverify endpoint is optional; if added, it must enqueue the same validated worker action, preserve authorization scope, and version findings/reports. No route may execute ad hoc security tools outside these controls.

## 6. Baseline commands and environment

Run from the repository root. Reuse an existing working virtual environment. On Windows PowerShell, the fresh setup is:

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m playwright install chromium
nmap --version
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m backend.auth create-user analyst
.venv\Scripts\python.exe -B -m unittest discover -s tests -v
.venv\Scripts\python.exe -m demo.xss_lab
```

With the lab running, start the backend in another terminal:

```powershell
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1
.venv\Scripts\python.exe -m tools.run_assessment --target http://127.0.0.1:3001
.venv\Scripts\python.exe -m demo.check_verification
```

Copy `.env.example` to the ignored `.env` or set server environment variables for `LLM_PROVIDER=openai`, an actual account-supported `LLM_MODEL`, and `LLM_API_KEY`. No model ID or credential is supplied by this repository. For PostgreSQL, set `DATABASE_URL` to a `postgresql+psycopg://...` SQLAlchemy URL before `alembic upgrade head`. On macOS, use `python3 -m venv .venv` and replace `.venv\Scripts\python.exe` with `.venv/bin/python` in the commands above. The TLS lab is separate: run `python -m demo.https_lab`, then `python -m demo.check_tls`; its generated CA/certificates stay in ignored `demo/.tls/`. Renew expired lab certificates with `python -m demo.https_lab --renew`.

For the same-namespace container demo, run `docker compose -f compose.demo.yml up --build`, then `docker compose -f compose.demo.yml exec webguard-demo python -m backend.auth create-user analyst`. Run the backend with one API worker. Docker's loopback is its own namespace; the Compose demo starts the lab and scanner together. Keep API keys out of source control. Additional API examples and polling behavior are in README/OpenAPI.

## 7. Interpretation boundaries

A saved report, successful outer dictionary, HTTP 200 API response, or empty findings array does not establish complete testing. Header presence does not establish policy effectiveness; a response without cookies says nothing about other pages. Preserve these boundaries alongside the TLS, SQL, browser, and coverage rules already defined above.

## 8. Final acceptance checklist

- [x] Fresh setup, migrations, user provisioning, login, and target creation work.
- [x] Authorization and exact scan scope are enforced throughout tool execution.
- [x] Full URL/port 3001 works through the API; work runs in the background.
- [ ] A real LLM selects individual tools and reacts to their actual results.
- [x] State, raw evidence, findings, verification, and concise trace persist across reads/restart.
- [x] SQL remains potential; scoped browser verification can confirm the unsafe HTML lab.
- [x] Errors/non-reproduction cannot falsely clear or confirm a finding.
- [x] Budgets, duplicate prevention, cancellation, and recovery are tested.
- [x] Scoring is deterministic, versioned, and consistent across API/report.
- [x] Person 3 can implement progress, findings/details, trace, history, dashboard, and reports from the API.
- [x] Escaped HTML report includes evidence, coverage, limitations, and agent summary.
- [x] Existing and new tests pass, or every remaining failure is explicitly recorded.
- [x] Live Nmap/LLM/browser validation and macOS/PostgreSQL/deployment validation are recorded separately from mocked tests.
- [x] No required implementation remains hidden behind a TODO or falsely marked complete.

## 9. Continuation ledger

Update this small table after each phase. Keep only actionable current status; avoid a long running diary. A resumed model should read this guide, inspect the changed files, and continue at the first incomplete phase.

| Phase | Status | Evidence / remaining work |
| --- | --- | --- |
| 0 Baseline | Complete (Windows) | Initial global-Python suite: 32/35 passed; three browser tests failed because Playwright was missing. Local HTTP lab and CLI ran: 8 findings; Nmap failed (executable absent); TLS on HTTP port reported `not_configured`; SQL verification reproduced a potential finding. Project `.venv` and Chromium were installed; browser tests now pass. The tracked CLI JSON output was restored after baseline inspection. |
| 1 Contracts/DB | Complete (SQLite); PostgreSQL live pending | Added versioned schemas, exact local URL canonicalization and server settings, queryable SQLAlchemy records with foreign keys/indexes, and a fixed Alembic initial revision. Fresh SQLite upgrade/downgrade/upgrade and Alembic check passed; structured evidence across two scans and FK enforcement passed. PostgreSQL offline DDL generated; local server credentials are unavailable for live migration. |
| 2 Registry/fixes | Complete (Windows) | ID-based registry, exact-origin request policy, shared request/rate budget inside multi-request engines, no environment HTTP proxies, bounded/redacted evidence, supported GET-input selection, and partial-status normalization. Browser blocks off-scope redirects/subresources, WebSockets, and service workers; verifier propagates nested failures and never auto-clears findings. Focused tests passed, including off-scope requests and budget exhaustion. |
| 3 Worker/lifecycle | Complete (Windows) | Durable queued rows, serial worker, cancellation, restart recovery, action-intent/result persistence, duplicate prevention, deadline/request budgets, and 30-second browser subprocess supervisor implemented. Lifecycle and API responsiveness tests passed. Run one API worker. |
| 4 Agent | Code complete; live check deferred | OpenAI Responses function-call adapter uses server-supplied model/key and one action per decision; no scripted live fallback. Adapter, scripted decision branching, and code-enforced coverage/eligibility tests passed. Live LLM lab run needs actual `LLM_MODEL` and `LLM_API_KEY`; neither is configured. User chose to leave live checks pending. Official API reference: https://developers.openai.com/api/docs/guides/function-calling. |
| 5 Verification | Complete (core) | Backend stores attempt history and applies type-specific status rules. Scoped Chromium confirmation raises HTML finding to confirmed/HIGH; SQL reproduction stays potential; later failure preserves confirmation. Registry/verifier tests passed. |
| 6 Risk | Complete (Windows) | Deterministic policy v1 score/order/dedup/null/provisional implementation; fixed-input tests passed, including HIGH confirmed + MEDIUM potential = 73.0. API/report parity passed. |
| 7 Auth/API | Complete (Windows) | Argon2 local provisioning, hashed expiring bearer sessions, bounded login failures, ownership, explicit CORS, queued scan API, paginated lists, trace, findings, dashboard, and retired legacy direct routes. Two API tests passed, including cross-user rejection, port 3001, cancellation, and responsive reads during work. |
| 8 Reporting | Complete (Windows) | Saved versioned HTML reports contain persisted scope, authorization, attack surface, evidence, verification, score, limits, recommendations, and trace. Escaped hostile evidence, restrictive CSP, stale-version flag, owner-only download, and API/report score parity passed in the report test. README now supplies Person 3's API handoff. |
| 9 Integration | Core checks passed; external checks deferred | Windows `.venv` suite: **67/67 passed**. Scripted full API/lab run observed confirmed unsafe HTML, potential unsafe SQL, weak-cookie finding, trace/history/score/HTML report; negative controls stayed unconfirmed. Focused backend tests also confirmed exact cookie verification and configured extra HTTPS origin selection. Fresh SQLite migration, user provisioning/login, Alembic check, and downgrade/re-upgrade passed. PostgreSQL offline DDL generated; local PostgreSQL 18 answers on 5432 but requires an unavailable password, so live migration/core tests remain pending. Docker Compose syntax and OpenAPI schemas/examples validated; Docker daemon absent, so image/demo startup untested. Nmap executable absent; `LLM_MODEL`/`LLM_API_KEY` unset, and user chose to defer live checks. Chromium/browser verification ran live on Windows. macOS unavailable. |

Current external prerequisites for final live validation: configured runtime LLM model/key, Nmap executable, PostgreSQL credentials, a running Docker daemon, and a macOS host. The user chose to leave live checks pending. Chromium is installed and verified on Windows. The scripted provider is test-only and is never used as a live fallback.
