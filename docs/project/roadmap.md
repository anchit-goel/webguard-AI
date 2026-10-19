# Project Roadmap

> **Audience**: Contributors, community members, and adopters  
> **Source of Truth**: Active codebase status and Architecture Decision Records (ADRs)

This document tracks completed milestones, active engineering initiatives, and deliberately deferred or out-of-scope capabilities for WebGuard AI.

---

## 1. Current State: Completed Capabilities

- [x] **Autonomous Reasoning Engine**:
  - 5-phase Observe → Plan → Act → Analyze → Decide loop.
  - Grounded database-pointer architecture (LLM passes record UUIDs, never raw URLs or attack strings).
  - Model adapters for Google Gemini, OpenAI, and local autonomous heuristic fallback.
- [x] **Core Security Tools (10 Registered Handlers)**:
  - Port and service discovery via Nmap and TCP socket probing.
  - HTTP header inspection, cookie attribute validation, and MIME-type auditing.
  - TLS handshake, certificate expiration, cipher, and HSTS analysis.
  - Same-origin HTML link and route crawling.
  - Reflected HTML injection detection with dynamic parameter discovery.
  - SQL syntax and runtime error detection against SQLite, PostgreSQL, and MySQL indicators.
- [x] **Active Verification Engine**:
  - Headless Playwright Chromium integration for DOM-level XSS confirmation.
  - Event trapping for JavaScript execution dialogs (`alert()`, `confirm()`, `prompt()`).
  - Separation of findings into `verified` (confirmed exploit) vs `potential` (heuristic signal).
- [x] **Deterministic Scoring (Policy v1)**:
  - Explicit baseline score of 100 with deduction weights ($W_s$) and verification multipliers ($M_s$).
  - SHA-256 fingerprinting for vulnerability deduplication.
  - Complete elimination of subjective LLM judgment in scoring.
- [x] **Safety & Scope Guardrails**:
  - Hard-coded loopback restriction (`127.0.0.1` and `localhost` only).
  - Request budgeting (default 60 requests), pacing (10 req/sec), and 5-minute deadline enforcement.
  - Read-only, bounded GET parameter fuzzing.
- [x] **Operator Interface & Reporting**:
  - Modern Neo-Brutalist React 18 + Vite dashboard with live decision streaming.
  - Argon2id password security with opaque 32-byte bearer sessions.
  - Sandboxed HTML audit report generation protected by strict CSP (`default-src 'none'`).
  - Built-in vulnerable test environments (`demo.xss_lab` and `demo.https_lab`).

---

## 2. In Progress

- [ ] **CI/CD Automation Action**:
  - Standalone GitHub Action to run WebGuard AI scans against ephemeral PR staging environments.
  - Automated PR comments with Policy v1 score regressions.
- [ ] **Expanded Parameter Mutation Dictionaries**:
  - Additional polyglot XSS vectors and nested JSON parameter parsing.
- [ ] **Enhanced Event Listeners for DOM XSS**:
  - Trapping `console.error` and DOM prototype pollutions in Playwright execution context.

---

## 3. Deliberately Deferred Features (With Rationale)

| Feature | Status | Engineering Rationale | Reference |
| :--- | :--- | :--- | :--- |
| **PDF Report Export** | Deferred | PDF rendering libraries (Weasyprint, wkhtmltopdf) introduce heavy C-library dependencies, complex font rendering bugs, and SSRF attack surface. Sandboxed HTML provides zero-dependency, interactive, auditable reports. | [ADR-0009](../architecture/decisions/ADR-0009-sandboxed-html-reports-over-pdf.md) |
| **Multi-Agent Swarms** | Deferred | Parallel uncoordinated agents create severe denial-of-service risks against local test targets and make reasoning logs non-linear and difficult to audit. A single sequential planner guarantees verifiable causality. | [ADR-0001](../architecture/decisions/ADR-0001-single-agent-architecture.md) |
| **POST / State-Changing Fuzzing** | Deferred | Automated blind fuzzing of POST, PUT, and DELETE routes can cause destructive data mutations, unintended financial transactions, or account lockouts. Fuzzing is strictly bounded to GET parameters. | [ADR-0012](../architecture/decisions/ADR-0012-bounded-get-only-input-testing.md) |
| **Automated Authenticated Crawling** | Deferred | Autonomous navigation behind complex OAuth2 / 2FA login walls risks executing destructive administrative actions (e.g. clicking "Delete Tenant"). | Future Scope |
| **External IP / Remote Range Scanning** | Intentionally Excluded | WebGuard AI is strictly engineered as a local developer security harness. Enabling arbitrary external scanning creates significant risk of weaponization and unauthorized attacks. | [ADR-0006](../architecture/decisions/ADR-0006-loopback-only-scope.md) |
