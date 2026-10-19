# WebGuard AI backend

WebGuard AI runs one authorized local assessment at a time. The backend selects from bounded security tools, stores the evidence and agent trace, and produces an escaped HTML report. The implementation sequence and current validation ledger are in [PERSON_2_IMPLEMENTATION.md](PERSON_2_IMPLEMENTATION.md).

## Windows setup from a fresh clone

Use Python 3.11 or later. Install Nmap and add `nmap` to PATH for live port scans. All targets in this release use `localhost` or `127.0.0.1`; the API canonicalizes both to `127.0.0.1` and preserves the requested port, path, and query.

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m playwright install chromium
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m backend.auth create-user analyst
.venv\Scripts\python.exe -B -m unittest discover -s tests -v
```

The user command prompts for a password of at least 12 characters. There is no default user or password. Configure `LLM_PROVIDER=openai`, an actual `LLM_MODEL` supported by your account, and `LLM_API_KEY` in server environment variables or an ignored `.env` copied from [.env.example](.env.example). No model ID or key is assumed. A scan without both fails with an explicit finish reason; scripted test decisions never run as a live fallback. `DATABASE_URL` defaults to SQLite at `webguard.db`; set a SQLAlchemy PostgreSQL URL for PostgreSQL. `FRONTEND_ORIGINS` lists explicit UI origins, and `ALLOWED_HTTPS_ORIGINS` lists any additional authorized local HTTPS origins. `TLS_CA_FILE` is a server-owned optional lab CA path.

Start the deliberately vulnerable HTTP lab and backend in separate terminals on the **same host**:

```powershell
.venv\Scripts\python.exe -m demo.xss_lab
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1
```

Open `http://127.0.0.1:8000/docs` for OpenAPI. Run exactly one API worker process: the first release uses one lifespan-owned serial queue. Queued scans survive restart; interrupted running scans become partial or failed and are not replayed. Cancellation is checked between bounded operations and requests, so an operation already in flight may finish first. The separate TLS lab is at `https://127.0.0.1:3443`; start it with `.venv\Scripts\python.exe -m demo.https_lab` and explicitly authorize its origin before using it. The HTTP port is never treated as an inferred HTTPS port.

## API handoff for Person 3

All non-health routes require `Authorization: Bearer <token>`. Login with `POST /api/auth/login` and `{"username":"analyst","password":"..."}`; logout with `POST /api/auth/logout`. Create a target with `POST /api/targets` and `{"url":"http://localhost:3001/"}`. A new URL or scope creates a new target. Start a scan with `POST /api/scans` and `{"target_id":"<UUID>","authorized":true}`; the response is HTTP 202 with a scan ID and initially `queued`. Every scan needs a fresh authorization confirmation.

Poll `GET /api/scans/{id}` and `GET /api/scans/{id}/actions?after_sequence=N` about every 1–2 seconds. Show stage and counters rather than a fabricated percentage. Statuses are `queued`, `running`, `completed`, `partial`, `failed`, and `cancelled`. `completed` means supported planned coverage finished, not that the target is safe. `partial` preserves useful evidence while identifying failed or limited coverage. Tool statuses are `success`, `partial`, `error`, `blocked`, `skipped`, `unsupported`, `unavailable`; finding statuses are `potential`, `confirmed`, `false_positive`, `informational`, `needs_review`. Verification outcomes are `reproduced`, `not_reproduced`, `confirmed`, `not_run`. A SQL indicator remains potential after reproduction; a scoped browser execution check can confirm reflected XSS.

Use `GET /api/scans` for history, `/api/scans/{id}/endpoints` for observed endpoints and inputs, `/api/scans/{id}/findings` for filtered findings, `/api/findings/{id}` for evidence and verification history, and `/api/dashboard` for owned aggregate data. List routes return `{items,total,limit,offset}` with default limit 50 and maximum 100; the endpoint route also has a paginated `inputs` object. Findings support `severity`, `status`, and `type` filters. The action route includes `latest_sequence` and `scan_status` for incremental polling. Errors use `{error:{code,message,details?}}`.

`security_score` ranges from 0 to 100 with higher meaning better **observed** posture. It is `null` with `overall_risk=UNKNOWN` when no application security check succeeded. `provisional=true` means the assessment is incomplete. Policy `v1` weights deduplicated confirmed and potential findings; a 100 does not prove safety. The report and API use the same stored score and risk.

For a terminal scan, call `POST /api/scans/{id}/reports`; it generates or reuses the current version. `GET /api/scans/{id}/reports` lists report versions and a `stale` flag. `GET /api/reports/{id}/download` returns the owned HTML artifact. Captured payloads and model text are escaped and the download blocks target resources with a restrictive CSP. The report includes scope, authorization, coverage, skipped checks, evidence, verification history, risk, recommendations, and trace.

## Packaging and local demo topology

[Dockerfile](Dockerfile) packages the backend with Nmap and Chromium. [compose.demo.yml](compose.demo.yml) starts the API and vulnerable lab in one container network namespace so `127.0.0.1:3001` refers to the lab from the scanner. A separate lab container would **not** be reachable through the backend container's loopback. The demo publishes only the API on host loopback. Person 3 can integrate a frontend at an explicitly configured `FRONTEND_ORIGINS` value without relaxing target scope.

When Docker is running, use `docker compose -f compose.demo.yml up --build`, then provision a user with `docker compose -f compose.demo.yml exec webguard-demo python -m backend.auth create-user analyst`. Set `LLM_MODEL` and `LLM_API_KEY` in the host environment before starting Compose for a live agent run. The named volume retains SQLite history and HTML reports. This Compose topology has passed configuration validation; container startup has not been run in the current Windows environment because its Docker daemon is unavailable.

The original CLI remains available for the Person 1 baseline: `.venv\Scripts\python.exe -m tools.run_assessment --target http://127.0.0.1:3001`. Its `results/assessment.json` is a single overwritten CLI output, not API scan history. Browser verification is available when Chromium is installed. The old direct `POST /api/http-analysis` and `/api/nmap-scan` endpoints have been removed; all application scans now use the authenticated queue and scope policy.
