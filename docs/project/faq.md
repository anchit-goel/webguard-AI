# Frequently Asked Questions (FAQ)

> **Audience**: General audience, prospective users, and contributors

---

### What makes WebGuard AI different from tools like OWASP ZAP or Burp Suite?
Traditional Dynamic Application Security Testing (DAST) scanners run static, brute-force dictionary attacks across all discovered routes. WebGuard AI pairs an autonomous AI agent with deterministic verification:
1. **Dynamic Tactical Planning**: The agent uses an Observe-Plan-Act loop to prioritize what to inspect based on real-time observations rather than blind dictionary sweeps.
2. **Grounded Execution**: The model is restricted to passing trusted database record IDs—it cannot hallucinate URLs, payloads, or findings.
3. **Headless Browser Proof-of-Exploit**: Discovered HTML injection signals are actively validated in a real headless Chromium instance. A finding is marked `verified` only if JavaScript dialog events (`alert()`) execute.
4. **Deterministic Policy v1 Scoring**: Scoring is mathematically computed from deduplicated findings rather than generated subjectively by an LLM prompt.

---

### Why does WebGuard AI only permit scans against `127.0.0.1` and `localhost`?
WebGuard AI is intentionally architected as a local developer security harness. Enforcing a hard-coded loopback boundary prevents the tool from being weaponized as an automated denial-of-service or unauthorized scanning agent against third-party web infrastructure. If you need to assess remote staging servers, forward the remote port locally via an SSH tunnel (`ssh -L 8080:localhost:8080 user@remote`).

---

### Can I run WebGuard AI completely offline without an LLM API key?
**Yes.** WebGuard AI provides an `AutonomousHeuristicProvider`. If no `LLM_API_KEY` is configured or if `LLM_PROVIDER=local` is selected, the system runs locally using priority heuristics. In this mode, zero network traffic leaves your workstation.

---

### Does WebGuard AI send my application data or sensitive cookies to external AI providers?
Before any scan state is passed to Google Gemini or OpenAI:
1. All authorization tokens, session cookies, passwords, and API keys are automatically stripped and replaced with `[redacted]` by `backend/agent/registry.py:_sanitize()`.
2. Payloads are truncated to a maximum of 4096 characters to prevent prompt bloat.
3. The prompt explicitly isolates untrusted target data from system instructions to prevent indirect prompt injection attacks.

---

### How is the Security Score calculated?
WebGuard AI uses **Policy v1**, an open and deterministic scoring formula:
$$\text{Score} = \max\left(0, 100 - \sum (W_s \times M_s)\right)$$
- Base score starts at `100`.
- Deductions are applied per unique finding fingerprint (Critical: -25, High: -15, Medium: -8, Low: -3, Info: 0).
- Deductions are multiplied by verification status (Verified: $1.0\times$, Potential: $0.7\times$, Unverified: $0.4\times$).
- The LLM never decides or manipulates the score. Read [Scoring Concepts](../concepts/scoring.md) for complete details.

---

### Why do SQL injection findings stay classified as "Potential"?
To prevent destructive data corruption (e.g. `DROP TABLE`, `UPDATE`, or `INSERT` mutations) and accidental denial-of-service, WebGuard AI identifies SQL injection using error-based response syntax indicators. It never executes active blind extraction queries. Therefore, SQLi is safely tagged as `potential` for manual human penetration testing review.

---

### How do I reset a lost administrator password?
Use the CLI utility provided in the `backend.auth` module:
```bash
python -m backend.auth reset-password admin "MyNewSuperPassphrase123!"
```
Passwords must be at least 12 characters long to satisfy Argon2id security policy.

---

### Can WebGuard AI scan HTTPS services with self-signed SSL certificates?
**Yes.** Supply the path to your Certificate Authority bundle in `.env`:
```dotenv
TLS_CA_FILE=demo/certs/ca.pem
ALLOWED_HTTPS_ORIGINS=https://127.0.0.1:3443
```
WebGuard AI will use this CA bundle to validate the TLS handshake without raising unhandled SSL verification errors.
