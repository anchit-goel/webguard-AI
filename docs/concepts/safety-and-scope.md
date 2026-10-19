# Safety Guardrails, Scope Enforcement, and Ethical Boundaries

> **In this page:** A comprehensive guide to WebGuard AI's safety architecture, detailing the loopback-only scope policy, request pacing, resource budgets, browser request interception, non-destructive probe boundaries, and ethical requirements.  
> **Audience:** Security teams, compliance officers, developers, and system administrators.

---

## The Local-Only Scope Boundary

WebGuard AI is intentionally engineered with a **hard-coded loopback restriction**. Both the frontend validator ([`targetUrl.ts`](frontend/src/lib/targetUrl.ts)) and the backend URL canonicalizer ([`backend/config.py`](backend/config.py)) reject any target whose host is not `localhost` or `127.0.0.1`:

```python
# backend/config.py: canonical_url()
if parsed.hostname not in {"localhost", "127.0.0.1"}:
    raise ValueError("LOCAL TARGETS ONLY: host must be localhost or 127.0.0.1")
```

### Why Loopback-Only?
1. **Legal Compliance & Safety:** Penetration testing tools execute active offensive operations—including SQL injection probes, reflected HTML payloads, and port scans. Running active probes against third-party systems without documented, mutual authorization is illegal under computer crime legislation (such as the Computer Fraud and Abuse Act).
2. **Denial-of-Service Prevention:** Bounding the target to loopback prevents an autonomous agent from inadvertently flooding public production infrastructure.

---

## Request Pacing and Resource Budgets

All HTTP requests across the crawler, route verifiers, input detectors, and verification tools are routed through a shared rate-limiting policy ([`tools/scope.py: RequestPolicy`](tools/scope.py)).

### Configurable Limits (Snapshot per Scan):

| Limit Name | Default Value | Environment Variable | Enforcement Mechanism |
|---|---|---|---|
| **Max Requests** | `300` requests | `WEBGUARD_REQUESTS` | Hard budget across the entire scan. Raises `BudgetExceeded` when reached. |
| **Pacing / Rate Limit** | `5` req/sec | `WEBGUARD_REQUESTS_PER_SECOND` | Injects sleep delays (`1 / requests_per_second`) before each request. |
| **Max Discovery Pages** | `30` pages | `WEBGUARD_DISCOVERY_PAGES` | Halts HTML crawling when limit is reached. |
| **Max Route Checks** | `20` checks | `WEBGUARD_ROUTE_CHECKS` | Bounds API candidate probes. |
| **Max Tested Inputs** | `10` inputs | `WEBGUARD_INPUTS` | Limits parameter fuzzing to the first 10 unique inputs. |
| **Max Agent Decisions** | `60` decisions | `WEBGUARD_DECISIONS` | Limits total agent loop iterations to prevent infinite loops. |
| **Browser Attempts** | `3` attempts | `WEBGUARD_BROWSER_ATTEMPTS` | Caps expensive headless browser launches. |
| **Scan Deadline** | `600` seconds (10m) | `WEBGUARD_DEADLINE_SECONDS` | Stops all agent activity when elapsed time exceeds deadline. |
| **Operation Retries** | `1` retry | `WEBGUARD_RETRIES` | Max retries for transient tool failures. |

---

## Headless Browser Interception & Sandboxing

Headless browser verification ([`tools/browser_verifier.py`](tools/browser_verifier.py)) introduces unique risks: an untrusted target page could attempt to navigate to external servers, download malicious files, or abuse local network services.

WebGuard AI implements **context-wide Playwright network interception**:

```mermaid
flowchart TD
    Browser[Playwright Chromium] -->|Outbound Request| Interceptor{Route Interception}
    Interceptor -->|URL matches target scheme + host + port| Allow[Route.continue: Allow local request]
    Interceptor -->|URL points to different host or unapproved port| Block[Route.abort: Immediate block]
```

- **Strict Origin Whitelist:** Every request (subresources, fetch/XHR, redirects) is validated against the scan's authorized origins. Any cross-origin or cross-port request is immediately blocked with `route.abort()`.
- **Disabled Web Workers & Service Workers:** Prevents untrusted scripts from registering background workers or caching offline payloads.
- **Process Supervision:** Browser runs in a dedicated subprocess with a strict 30-second timeout to prevent orphaned hanging processes.

---

## Non-Destructive Probe Policy

To ensure development databases and services are never damaged:

1. **GET-Only Crawling and Testing:** The scanner only executes HTTP `GET` requests against application inputs.
2. **Safe Handling of Forms:** When the crawler discovers HTML forms with `POST`, `PUT`, or `DELETE` methods, it records them as `ObservedInput` but assigns a skip reason:
   ```
   skip_reason = "Skipped non-GET form"
   ```
   This prevents the scanner from submitting destructive state-changing actions (such as account deletion, payment transactions, or database inserts).
3. **Harmless Probes:** Injection detectors use non-destructive diagnostic strings:
   - XSS uses harmless custom tags `<wg-probe ...>` or `window.__wg_executed = true`.
   - SQLi uses a single quote `'` and checks for syntax errors, without `DROP TABLE`, `UNION SELECT`, or sleep attacks.

---

## Ethical and Authorized Use Policy

WebGuard AI is designed solely for defensive security engineering, educational research, and authorized auditing. Users must adhere to the following principles:

- **Ownership or Written Authorization:** Never target a web application unless you own the code and host, or possess explicit, written authorization from the system owner.
- **Controlled Demo Labs:** For testing and learning, use the built-in deliberately vulnerable demonstration labs provided in `demo/` (`xss_lab.py` and `https_lab.py`).
- **No Malicious Use:** The software must not be used for unauthorized reconnaissance, extortion, denial of service, or exploitation.
