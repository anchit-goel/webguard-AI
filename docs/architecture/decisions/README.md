# Architecture Decision Records (ADRs)

> **In this page:** Index of Architecture Decision Records (ADRs) documenting the key design decisions, trade-offs, and historical context of the WebGuard AI codebase.  
> **Audience:** Architects, contributors, and security auditors.

---

## What is an ADR?

An **Architecture Decision Record (ADR)** captures a significant architectural decision along with its context, alternatives considered, and consequences. This directory maintains a permanent historical ledger explaining **why** WebGuard AI was designed the way it is.

---

## Decision Index

| ID | Title | Status | Date | Area |
|---|---|---|---|---|
| [ADR-0001](ADR-0001-single-agent-architecture.md) | Single Security Assessment Agent Architecture | Accepted | 2026-10 | AI Orchestration |
| [ADR-0002](ADR-0002-serial-worker-queue.md) | Lifespan-Managed Serial Background Worker | Accepted | 2026-10 | Job Queue |
| [ADR-0003](ADR-0003-sqlite-primary-postgresql-compatible.md) | SQLite by Default with PostgreSQL Compatibility | Accepted | 2026-10 | Storage |
| [ADR-0004](ADR-0004-deterministic-policy-v1-scoring.md) | Deterministic Policy v1 Scoring vs. LLM Judgment | Accepted | 2026-10 | Scoring |
| [ADR-0005](ADR-0005-code-enforced-guardrails.md) | Code-Enforced Preconditions vs. Prompt-Only Guardrails | Accepted | 2026-10 | AI Safety |
| [ADR-0006](ADR-0006-loopback-only-scope.md) | Hard-Coded Loopback Scope Policy | Accepted | 2026-10 | Scope & Safety |
| [ADR-0007](ADR-0007-headless-browser-xss-verification.md) | Headless Chromium XSS Execution Verification | Accepted | 2026-10 | Verification |
| [ADR-0008](ADR-0008-sqli-as-potential-status.md) | Restricting SQL Injection Findings to "Potential" Status | Accepted | 2026-10 | Safety & Exploits |
| [ADR-0009](ADR-0009-sandboxed-html-reports-over-pdf.md) | Sandboxed HTML Reports with Strict CSP over PDF | Accepted | 2026-10 | Reporting |
| [ADR-0010](ADR-0010-incremental-cursor-polling-over-websockets.md) | Incremental Cursor Polling over WebSockets / SSE | Accepted | 2026-10 | Frontend / API |
| [ADR-0011](ADR-0011-argon2-and-opaque-bearer-sessions.md) | Argon2id Password Hashing and Opaque Bearer Tokens | Accepted | 2026-10 | Security / Auth |
| [ADR-0012](ADR-0012-bounded-get-only-input-testing.md) | Bounded GET-Only Input Testing | Accepted | 2026-10 | Pentest Engine |
