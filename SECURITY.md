# Security Policy

WebGuard AI takes the security of its autonomous scanner and its operational sandbox seriously. This document details supported versions, the vulnerability disclosure process, and the core architectural guardrails that enforce responsible use.

---

## 1. Supported Versions

Security patches and critical bug fixes are applied to the active `main` branch.

| Version | Supported | Notes |
| :--- | :--- | :--- |
| `0.1.x` (current) | Yes | Active development |
| `< 0.1.0` | No | Unsupported |

---

## 2. Reporting a Vulnerability

If you discover a security vulnerability in WebGuard AI (such as an authentication bypass, scope escape, remote code execution in tool execution, or report sandbox escape):

1. **Do not open a public GitHub issue.**
2. Send an email to the security response team at **`security@webguard.internal`** (or create a private GitHub Security Advisory).
3. Include the following details in your report:
   - Detailed description of the vulnerability and potential impact.
   - Exact steps or minimal proof-of-concept (PoC) script to reproduce.
   - Affected files and components.
   - Any proposed remediation or patch.

### Disclosure Timeline
- **Initial Response**: Within 48 hours of receipt.
- **Triage & Assessment**: Within 5 business days.
- **Remediation & Patch**: Target resolution within 30 calendar days before public disclosure.

---

## 3. Built-in Safety Model & Scope Restrictions

WebGuard AI incorporates code-enforced guardrails to prevent accidental denial-of-service, unintended data destruction, and unauthorized targeting:

1. **Loopback-Only Target Policy**: The core scanner (`backend/agent/scope.py`) strictly permits targets resolving to `127.0.0.1` or `localhost`. Requests targeting public IPs, local area subnets, or cloud hosts are rejected at the API boundary.
2. **Request Budgets & Pacing**: Every scan operates under a hard budget ceiling (default: 60 HTTP requests, max 200) and rate pacing (default: 10 req/sec) via `tools.scope.RequestPolicy`.
3. **Bounded GET-Only Fuzzing**: Parameter injection testing is restricted to HTTP GET requests. Blind automated fuzzing of POST, PUT, and DELETE forms is explicitly disabled to prevent state-destroying database mutations.
4. **Sandboxed HTML Reports**: Audit reports use semantic HTML with a strict Content-Security-Policy (`default-src 'none'; style-src 'unsafe-inline'; sandbox`). All captured exploit payloads and evidence are sanitized via `html.escape()` to prevent stored XSS against operators.
5. **Argon2id Session Security**: Passwords require $\ge 12$ characters and are hashed using Argon2id with random 32-byte salts. Authenticated sessions use cryptographically secure 32-byte hex tokens stored as SHA-256 hashes.

---

## 4. Responsible & Ethical Use Statement

> **WARNING**: WebGuard AI is designed and distributed strictly for authorized security evaluations of local applications and developer environments.

- You must **only** target applications that you own or for which you have received prior, explicit, and written authorization to test.
- Running automated security scanners against third-party applications without authorization violates computer crime laws in most jurisdictions.
- The project maintainers accept no liability and are not responsible for any misuse, unauthorized scanning, service interruption, or damages caused by this software.
