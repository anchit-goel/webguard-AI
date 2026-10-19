# Honest Known Limitations

> **Audience**: Security professionals, engineering leads, and prospective users  
> **Source of Truth**: `backend/agent/scope.py`, `backend/agent/limits.py`, `tools/input_testing.py`, `backend/services/scan_worker.py`

WebGuard AI prioritizes safety, determinism, and non-destructive execution over boundless scanning. This document openly outlines the system's technical boundaries and constraints.

---

## 1. Scope & Network Limitations

### Loopback-Only Scanning
WebGuard AI's core network stack enforces a strict loopback containment policy. Targets must resolve to `127.0.0.1` or `localhost`.
- **Cannot Scan Remote IP Addresses**: Public IP addresses, domains, and remote staging environments are rejected with HTTP 400.
- **Workaround**: Remote targets must be explicitly forwarded to loopback via an SSH tunnel:
  ```bash
  ssh -L 8080:localhost:8080 dev-user@staging-server
  ```
  Then scan `http://127.0.0.1:8080`.

### Single Active Scan (Serial Execution)
The `ScanWorker` engine processes scans strictly one at a time.
- **Concurrent Dispatch Rejection**: Submitting a new scan while an existing scan is executing results in an immediate `409 Conflict` error.
- **No Swarm Scanning**: WebGuard AI cannot scan an entire cluster of 50 microservices in parallel.

---

## 2. Crawling & Input Fuzzing Limitations

### Bounded GET-Only Input Testing
Active parameter injection (for both XSS and SQLi) is strictly restricted to HTTP GET requests.
- **No POST Body Fuzzing**: Forms submitting JSON payloads via POST, PUT, or PATCH are not actively injected with payloads.
- **Rationale**: Blind automated fuzzing of POST routes can trigger state-destroying mutations (e.g. deleting database rows, resetting passwords, or executing financial transactions).

### No Authenticated Session Crawling
WebGuard AI does not currently support authenticated user sessions.
- **Behind-Login Routes**: Endpoints requiring session cookies, JWT bearer headers, or multi-factor authentication cannot be crawled.
- **No CAPTCHA Solving**: Pages gated by CAPTCHAs or Cloudflare Turnstile cannot be traversed.

---

## 3. Vulnerability Verification Boundaries

### SQL Injection Remains "Potential"
Unlike XSS, which is verified through active DOM alert interception, SQL injection findings remain classified as `potential`:
- **Heuristic Error Signals Only**: The detector recognizes database syntax and runtime error signatures (SQLite, Postgres, MySQL).
- **No Blind or Time-Based Extraction**: The scanner does not execute `SLEEP(5)` or boolean blind extraction queries to prove exploitation, preventing accidental database locking or denial-of-service.
- **Human Verification Required**: Security engineers must manually confirm SQLi findings reported by WebGuard AI.

### Headless Browser Execution Cap
To prevent memory exhaustion and browser process leaks on developer workstations:
- Headless Chromium verification is capped at a maximum of **5 attempts** per scan (configurable via `WEBGUARD_BROWSER_ATTEMPTS`).
- The browser sandbox intercepts JavaScript `alert()`, `confirm()`, and `prompt()` dialogs, but does not currently trace silent prototype pollution or asynchronous web-worker execution.

---

## 4. Scan Budgets & Timing Constraints

WebGuard AI enforces hard budget ceilings:
- **Request Cap**: Default limit of **60 HTTP requests** per scan. Large Single Page Applications (SPAs) with hundreds of endpoints will receive partial coverage.
- **Execution Deadline**: Hard timeout of **300 seconds (5 minutes)**. Scans exceeding this deadline transition to `timed_out`.
- **Pacing Delay**: Default rate limit of **10 requests per second** to prevent overwhelming local development servers.
