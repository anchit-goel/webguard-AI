# Changelog

All notable changes to the WebGuard AI project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- Comprehensive open-source documentation suite under `/docs` with concepts, architecture diagrams, API reference, guides, and 12 Architecture Decision Records (ADRs).
- Root open-source governance documents: `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, and `CHANGELOG.md`.

---

## [0.1.0] - 2026-10-19

### Added
- **Autonomous Reasoning Engine**:
  - Observe → Plan → Act → Analyze → Decide cycle with grounded option filtering (`backend/agent/loop.py`).
  - Native function-calling provider integration for Google Gemini and OpenAI.
  - Offline `AutonomousHeuristicProvider` fallback when no LLM API key is present.
  - Grounded database-pointer architecture: LLM passes UUID records, never raw URLs or attack strings.
- **Security Analysis Tools (10 Handlers)**:
  - `nmap_scan`: Local port inspection and service probing.
  - `http_analysis`: Header inspection, cookie attribute validation (Secure, HttpOnly, SameSite), and MIME auditing.
  - `tls_analysis`: TLS cipher suite verification, certificate expiry, and HSTS checking.
  - `endpoint_discovery`: Bounded same-origin HTML link and route crawling.
  - `route_verification`: Candidate API endpoint probing.
  - `parameter_discovery`: Extracting injectable query and form parameters.
  - `test_reflected_xss`: Bounded GET parameter fuzzing for reflected HTML injection indicators.
  - `test_sql_injection`: Database syntax error detection (SQLite, Postgres, MySQL) tagged as potential.
  - `verify_finding`: Verification re-testing using configured browser policy.
  - `finish_assessment`: Assessment finalization with factual summary and coverage explanation.
- **Active Exploit Verification**:
  - Headless Playwright Chromium integration trapping JavaScript dialog events (`alert()`, `confirm()`, `prompt()`) for zero-false-positive XSS verification.
- **Deterministic Policy v1 Scoring**:
  - Mathematical 0-100 scoring baseline subtracting severity weights ($W_s$) multiplied by verification status ($M_s$).
  - SHA-256 fingerprinting for vulnerability deduplication.
- **Safety & Scope Guardrails**:
  - Hard-coded loopback-only restriction (`127.0.0.1` and `localhost`).
  - Request pacing (10 req/s), request budgeting (60 req max), and 300s deadline enforcement.
- **Reporting & Visualization**:
  - Sandboxed HTML audit report generator protected by strict CSP (`default-src 'none'; style-src 'unsafe-inline'; sandbox`).
  - Full-featured Neo-Brutalist React 18 + Vite frontend dashboard with live decision streaming and score cards.
  - Built-in vulnerable test environments: `demo.xss_lab` (port 3001) and `demo.https_lab` (port 3443).
- **Authentication**:
  - Argon2id password hashing with $\ge 12$ character enforcement.
  - Opaque 32-byte cryptographically secure bearer session tokens.
