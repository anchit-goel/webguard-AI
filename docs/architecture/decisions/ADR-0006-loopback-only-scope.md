# ADR-0006: Hard-Coded Loopback Scope Policy

## Status
Accepted

## Context
WebGuard AI executes active offensive penetration testing techniques—including port scanning, SQL injection syntax probes, and XSS fuzzing. Launching active attacks against external public websites without written authorization violates computer crime statutes worldwide. An open-source autonomous agent capable of targeting arbitrary public domains could easily be abused or cause unintended damage to third-party infrastructure.

## Decision
Enforce a **hard-coded loopback-only restriction** across both the backend ([`backend/config.py: canonical_url`](backend/config.py)) and the frontend ([`frontend/src/lib/targetUrl.ts`](frontend/src/lib/targetUrl.ts)). All targets must resolve to `127.0.0.1` or `localhost`. Any request targeting an external domain or public IP is rejected before dispatch.

## Alternatives Considered
1. **Configurable Domain Whitelist:** Allowing users to configure arbitrary external domains in `.env`. Rejected for this academic release to eliminate misuse liability.
2. **Warning Banner Only:** Displaying an ethical use warning but permitting external URLs. Rejected because autonomous agents can inadvertently escalate probe intensity beyond safe limits.

## Consequences & Trade-offs
### Positive:
- **Absolute Legal Safety:** Impossible for an unintended or errant scan to hit public infrastructure.
- **Controlled Demo Integrity:** Protects academic evaluators and students from accidental legal violations.

### Negative:
- **Testing Remote Staging Requires a Tunnel:** Assessing remote staging servers requires users to establish an SSH tunnel or local reverse proxy (e.g. `ssh -L 8080:localhost:443`).
