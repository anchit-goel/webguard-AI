# WebGuard AI Documentation

Welcome to the official documentation for **WebGuard AI**, an agentic web application security scanner designed for authorized local developer assessments.

---

## Documentation Index

### 🚀 Getting Started
- **[Quickstart](getting-started/quickstart.md)**: Zero to your first automated scan in under 5 minutes using the included demo lab.
- **[Installation](getting-started/installation.md)**: System prerequisites, Python virtual environment, Playwright Chromium, Nmap, and database setup.
- **[Configuration](getting-started/configuration.md)**: Exhaustive reference for environment variables, LLM provider credentials, and scan safety limits.
- **[Troubleshooting](getting-started/troubleshooting.md)**: Resolutions for common issues including loopback rejection, missing Playwright binaries, serial queue locks, and CORS errors.

---

### 🧠 Core Concepts
- **[Overview & Philosophy](concepts/overview.md)**: What WebGuard AI is, who it is for, core design principles, and a web security glossary.
- **[The Agent Loop](concepts/agent-loop.md)**: The 5-phase Observe → Plan → Act → Analyze → Decide cycle and grounded option pre-filtering.
- **[Findings & Verification](concepts/findings-and-verification.md)**: Vulnerability data model, lifecycle states, headless browser XSS execution, and rationale for potential SQLi.
- **[Deterministic Scoring](concepts/scoring.md)**: Policy v1 scoring formula, severity weights ($W_s$), verification multipliers ($M_s$), fingerprint deduplication, and worked examples.
- **[Safety & Scope Guardrails](concepts/safety-and-scope.md)**: Loopback-only enforcement, request budgeting, rate pacing, network interception, and ethical boundaries.

---

### 🏗️ Architecture & Internals
- **[System Overview](architecture/system-overview.md)**: 5-layer system architecture, component boundaries, and end-to-end Mermaid sequence flow.
- **[FastAPI Backend](architecture/backend.md)**: Application layout, lifespan management, dependency injection, and uniform error envelopes.
- **[Agent Orchestration](architecture/agent-orchestration.md)**: Provider subsystem, native function-calling schemas, prompt injection isolation, and the Decision model.
- **[Security Tools Reference](architecture/security-tools.md)**: Deep technical reference for all 10 registered security tools, inputs, outputs, and limits.
- **[Job Queue & Worker](architecture/job-queue.md)**: Serial background execution (`ScanWorker`), lifecycle states, cancellation semantics, and crash recovery.
- **[Database Architecture](architecture/database.md)**: SQLAlchemy 2.0 ORM, Alembic migrations, full 13-table Mermaid ER diagram, and SQLite/PostgreSQL support.
- **[Frontend Architecture](architecture/frontend.md)**: React 18, Vite 6, TypeScript, Neo-Brutalist design tokens, Zustand/sessionStorage, and incremental cursor polling.
- **[Security Model](architecture/security-model.md)**: Argon2id password security, opaque bearer session tokens, report sandboxing, and threat model matrix.
- **[Architecture Decision Records (ADRs)](architecture/decisions/README.md)**: Formal records of architectural choices:
  - [ADR-0001: Single Security Agent](architecture/decisions/ADR-0001-single-agent-architecture.md)
  - [ADR-0002: Serial Worker Queue](architecture/decisions/ADR-0002-serial-worker-queue.md)
  - [ADR-0003: SQLite Primary with PostgreSQL Compatibility](architecture/decisions/ADR-0003-sqlite-primary-postgresql-compatible.md)
  - [ADR-0004: Deterministic Policy v1 Scoring](architecture/decisions/ADR-0004-deterministic-policy-v1-scoring.md)
  - [ADR-0005: Code-Enforced Guardrails over Prompt-Only Restrictions](architecture/decisions/ADR-0005-code-enforced-guardrails.md)
  - [ADR-0006: Loopback-Only Scope Enforcement](architecture/decisions/ADR-0006-loopback-only-scope.md)
  - [ADR-0007: Headless Browser XSS Verification](architecture/decisions/ADR-0007-headless-browser-xss-verification.md)
  - [ADR-0008: SQL Injection Classified as Potential](architecture/decisions/ADR-0008-sqli-as-potential-status.md)
  - [ADR-0009: Sandboxed HTML Reports over PDF](architecture/decisions/ADR-0009-sandboxed-html-reports-over-pdf.md)
  - [ADR-0010: Incremental Cursor Polling over WebSockets](architecture/decisions/ADR-0010-incremental-cursor-polling-over-websockets.md)
  - [ADR-0011: Argon2id Hashing and Opaque Bearer Sessions](architecture/decisions/ADR-0011-argon2-and-opaque-bearer-sessions.md)
  - [ADR-0012: Bounded GET-Only Input Testing](architecture/decisions/ADR-0012-bounded-get-only-input-testing.md)

---

### 📡 API Reference
- **[API Overview](api/overview.md)**: Base URL, Bearer authentication, pagination, polling conventions, and error format.
- **[API Reference](api/reference.md)**: Complete specification for all 19 REST endpoints with schemas, response models, and curl examples.

---

### 📖 Practical Guides
- **[Running a Scan](guides/running-a-scan.md)**: End-to-end walkthrough for launching and monitoring scans via Web UI and REST API.
- **[Demo Labs Reference](guides/demo-labs.md)**: Comprehensive route map and scenarios for `demo.xss_lab` (:3001) and `demo.https_lab` (:3443).
- **[Generating Reports](guides/reports.md)**: Creating, sandboxed iframe viewing, and exporting HTML audit reports.
- **[Adding a Security Tool](guides/adding-a-tool.md)**: Step-by-step tutorial on developing and registering a new security tool with grounded database record IDs.
- **[Adding an LLM Provider](guides/adding-an-llm-provider.md)**: Guide to extending `backend/agent/provider.py` with custom model inference adapters.
- **[Testing Guide](guides/testing.md)**: Test architecture, running pytest (67 tests) and Vitest (28 tests), and deterministic `ScriptedProvider`.
- **[Deployment Guide](guides/deployment.md)**: Docker Compose, systemd service, Nginx reverse proxy, and PostgreSQL configuration.

---

### 🧭 Project & Community
- **[Project Roadmap](project/roadmap.md)**: Completed capabilities, active initiatives, and deferred features with engineering rationale.
- **[Honest Known Limitations](project/limitations.md)**: Technical boundaries covering serial queueing, loopback scope, GET-only fuzzing, and SQLi status.
- **[Frequently Asked Questions (FAQ)](project/faq.md)**: Answers to common questions regarding privacy, offline execution, scoring, and security differences.
- **[Documentation Audit & Changelog](CHANGELOG-DOCS.md)**: Complete audit of moved documents, code vs old-doc discrepancies, and resolution ledger.
