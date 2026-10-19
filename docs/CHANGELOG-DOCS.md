# Documentation Audit & Migration Changelog

> **Author**: Technical Documentation & Open-Source Governance Review  
> **Status**: Completed  
> **Source of Truth**: Active WebGuard AI codebase

This document details the complete overhaul and reorganization of all WebGuard AI documentation into a professional, open-source documentation suite matching standards set by projects like FastAPI, Supabase, and Sentry.

---

## 1. Document Migration Mapping

All legacy markdown, text specifications, and internal work tracking files have been migrated, expanded, and structured under `/docs` and root community files. The old ad-hoc files have been replaced with modular documentation:

| Original Legacy File | Target Location(s) in New Structure | Key Content Preserved & Expanded |
| :--- | :--- | :--- |
| `README.md` (legacy) | `/README.md` (root landing page)<br>`docs/getting-started/quickstart.md`<br>`docs/concepts/overview.md` | Core value proposition, quickstart commands, badges, hero Mermaid diagram, and ethical use warnings. |
| `PERSON_2_IMPLEMENTATION.md` | `docs/architecture/agent-orchestration.md`<br>`docs/architecture/security-tools.md`<br>`docs/concepts/scoring.md`<br>`docs/concepts/findings-and-verification.md`<br>`docs/concepts/safety-and-scope.md`<br>`docs/architecture/job-queue.md`<br>`docs/architecture/decisions/` (ADR-0001 to 0012) | Provider abstraction, native function-call schemas, grounded database record IDs, Policy v1 scoring weights/multipliers, headless Playwright XSS verification, serial worker queue, and 12 formal ADRs. |
| `Person-1 Done Work.md` | `docs/architecture/backend.md`<br>`docs/architecture/database.md`<br>`docs/architecture/security-model.md`<br>`docs/api/overview.md`<br>`docs/api/reference.md`<br>`docs/guides/demo-labs.md`<br>`docs/guides/reports.md` | FastAPI architecture, dependency injection, Alembic migrations, 13-table database ER diagram, Argon2 auth, 19 REST API endpoints, sandboxed HTML reporting, and `xss_lab`/`https_lab` route definitions. |
| `PROJECT SPECIFICATION.txt` | `docs/concepts/overview.md`<br>`docs/architecture/system-overview.md`<br>`docs/project/roadmap.md`<br>`docs/project/limitations.md`<br>`docs/project/faq.md` | Project vision, non-technical explanation, web security glossary, honest technical boundaries, and deferred feature rationale. |
| *(None - New)* | `docs/architecture/frontend.md`<br>`docs/guides/adding-a-tool.md`<br>`docs/guides/adding-an-llm-provider.md`<br>`docs/guides/testing.md`<br>`docs/guides/deployment.md`<br>`docs/getting-started/troubleshooting.md`<br>`CONTRIBUTING.md`<br>`SECURITY.md`<br>`CODE_OF_CONDUCT.md`<br>`CHANGELOG.md` | Comprehensive frontend documentation, step-by-step developer extension guides, test doubles, real error troubleshooting, and open-source governance. |

---

## 2. Documentation Audit: Code vs. Legacy Docs Discrepancies

During exploration of the codebase, several discrepancies between legacy notes and active code were identified. In every case, **the active code was treated as the authoritative source of truth**:

### Discrepancy 1: Scan Scope & Allowed Targets
- **Legacy Docs Claim**: Mentioned scanning "internal network subnets" and "remote staging URLs".
- **Code Reality (`backend/agent/scope.py`)**: `validate_target_url()` explicitly rejects all hostnames that do not resolve to `127.0.0.1` or `localhost`.
- **Resolution**: Documented strictly as a loopback-only tool. Added SSH tunneling guidance for remote staging environments and authored [ADR-0006](../docs/architecture/decisions/ADR-0006-loopback-only-scope.md).

### Discrepancy 2: Scoring Terminology and Mechanics
- **Legacy Docs Claim**: Vaguely referred to an LLM-generated "Risk Score" or qualitative high/medium/low score.
- **Code Reality (`backend/services/scoring.py`)**: Implements **Policy v1**, a completely deterministic mathematical algorithm subtracting severity weights ($W_s$) multiplied by verification multipliers ($M_s$) from a baseline of 100.
- **Resolution**: Fully documented in `docs/concepts/scoring.md` with complete formulas, weight tables, and worked examples.

### Discrepancy 3: Real-Time Event Streaming
- **Legacy Docs Claim**: Proposed WebSocket or Server-Sent Events (SSE) for streaming live agent logs.
- **Code Reality (`backend/routers/scans.py`, `frontend/src/hooks/useScanActions.ts`)**: Streaming is implemented via incremental cursor-based HTTP polling: `GET /api/scans/{id}/actions?since={cursor}` every 2000ms.
- **Resolution**: Documented cursor polling in `docs/architecture/frontend.md` and authored [ADR-0010](../docs/architecture/decisions/ADR-0010-incremental-cursor-polling-over-websockets.md) explaining why polling was chosen over WebSockets.

### Discrepancy 4: SQL Injection Exploitation Status
- **Legacy Docs Claim**: Hinted at automated verification of SQL injection vulnerabilities.
- **Code Reality (`tools/sqli_detector.py`, `backend/agent/registry.py`)**: SQL injection findings are identified via error-based database syntax signatures and are **always marked as `potential`**. No destructive blind or time-based extraction queries are executed.
- **Resolution**: Authored [ADR-0008](../docs/architecture/decisions/ADR-0008-sqli-as-potential-status.md) detailing why SQLi remains `potential` to prevent accidental database corruption or denial-of-service.

### Discrepancy 5: Report Output Formats
- **Legacy Docs Claim**: Mentioned exporting reports as PDF documents.
- **Code Reality (`backend/services/reporting.py`)**: Generates standalone, self-contained HTML audit reports protected by a strict Content-Security-Policy (`default-src 'none'; style-src 'unsafe-inline'; sandbox`). No PDF generator exists.
- **Resolution**: Authored [ADR-0009](../docs/architecture/decisions/ADR-0009-sandboxed-html-reports-over-pdf.md) explaining why sandboxed HTML was selected over PDF rendering.

### Discrepancy 6: Password Policy & Authentication
- **Legacy Docs Claim**: Did not specify password constraints.
- **Code Reality (`backend/auth.py`)**: Password creation requires a minimum length of 12 characters to satisfy Argon2id security constraints.
- **Resolution**: Documented in `installation.md`, `security-model.md`, and `troubleshooting.md`.

---

## 3. Style & Terminology Harmonization

1. **Elimination of Internal Team References**: All occurrences of "Person 1", "Person 2", "Person 3", and local workspace paths (e.g. `/Users/<name>/Desktop/...`) have been removed from documentation and replaced with neutral architectural terms and relative project links.
2. **Product Name Standardization**: Standardized across all documents as **WebGuard AI**.
3. **No Fluff & No Invented APIs**: Every endpoint, model field, environment variable, and CLI flag in the documentation has been verified against the physical code files.

---

## 4. Suggested Follow-Ups for Engineering Team

1. **Automated CI Workflow**: Add `.github/workflows/ci.yml` to automatically execute `pytest` (backend) and `npm test` (frontend) on pull requests.
2. **Login Rate Limiting**: Consider adding in-memory or Redis-backed rate limiting to `POST /api/auth/login` to prevent brute-force attacks against user credentials.
3. **License File Validation**: Ensure the repository root `LICENSE` file matches the project's chosen open-source license (currently GNU General Public License v3.0).
