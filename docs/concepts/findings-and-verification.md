# Finding Lifecycle and Vulnerability Verification

> **In this page:** Explains how security findings are represented, how their lifecycle transitions occur, the code-enforced rules for vulnerability verification, why SQL injection remains "potential", how headless browser XSS execution works, and how sensitive data is redacted.  
> **Audience:** Penetration testers, security auditors, and backend engineers.

---

## The Finding Data Model

Every security finding in WebGuard AI is persisted as a distinct record in the `findings` table ([`backend.models.Finding`](backend/models.py)). Findings are decoupled from arbitrary engine hashes and assigned immutable UUIDs.

Key attributes of a finding include:

- **Source Type (`source_type`):** The technical category from the detection tool (e.g., `HTML_INJECTION_INDICATOR`, `SQL_INJECTION_INDICATOR`, `MISSING_SECURITY_HEADER`, `COOKIE_SECURITY`, `SERVER_HEADER_DISCLOSURE`).
- **Source Severity (`source_severity`):** The initial severity assigned by the detection engine.
- **Effective Severity (`effective_severity`):** The active severity used for scoring, which can be upgraded upon definitive verification (e.g., upgraded to `HIGH` when browser execution confirms XSS).
- **Status (`status`):** The verification state of the finding (`potential`, `confirmed`, `needs_review`, `informational`, `false_positive`).
- **Verified Classification (`verified_classification`):** Set upon successful exploitation verification (e.g., `REFLECTED_XSS`).
- **Review Required (`review_required`):** A boolean flag indicating whether human analyst review is necessary.

---

## Finding Lifecycle State Machine

The finding status advances strictly according to evidence-based backend logic ([`backend/services/verification.py`](backend/services/verification.py)), independent of LLM assertions:

```mermaid
stateDiagram-v2
    [*] --> InitialFinding: Tool Execution (e.g., xss_detector)
    
    state InitialFinding {
        [*] --> potential: Security weakness detected
        [*] --> informational: Informational disclosure
    }
    
    potential --> confirmed: Browser confirms XSS execution<br>OR Config issue reproduced
    potential --> needs_review: Verification does not reproduce
    potential --> potential: SQLi error reproduced (remains potential)
    
    confirmed --> confirmed: Subsequent non-reproduction does NOT downgrade
    
    needs_review --> confirmed: Manual / subsequent recheck reproduces
    
    note right of false_positive
        Automated code NEVER assigns false_positive in this release.
        Reserved strictly for evidence-backed human review.
    end note
```

---

## Code-Enforced Verification Rules

When `verify_finding` is executed, the backend evaluates the result using the matrix below:

| Finding Type | Verification Mechanism | Outcome | Resulting Status | Resulting Severity | Rationale |
|---|---|---|---|---|---|
| **`HTML_INJECTION_INDICATOR`** | Headless Chromium executes probe | `marker_executed: true` | `confirmed` | Upgraded to `HIGH` (`REFLECTED_XSS`) | Execution marker ran inside the browser DOM. |
| **`HTML_INJECTION_INDICATOR`** | HTTP replay without browser | `reproduced` | `potential` | Unchanged | Reflection observed in HTML source, but JavaScript execution is not yet proven. |
| **`SQL_INJECTION_INDICATOR`** | HTTP replay with SQL quote probe | `reproduced` | `potential` | Unchanged | A database error indicator was reproduced, but active exploitation is intentionally not performed. |
| **`MISSING_SECURITY_HEADER`** | HTTP replay check | `reproduced` | `confirmed` | Unchanged | Identical absence of required header confirmed on follow-up request. |
| **`COOKIE_SECURITY`** | HTTP replay check | `reproduced` | `confirmed` | Unchanged | Insecure cookie flags (`HttpOnly`, `Secure`, `SameSite`) reproduced on follow-up request. |
| **Any Finding Type** | Any check | `not_reproduced` | `potential` / `needs_review` | Unchanged | Network timing, rate limits, or transient state may have masked the issue; not automatically cleared. |
| **Any Confirmed Finding** | Any check | Any outcome | `confirmed` | Unchanged | **Prior confirmation is retained.** A subsequent failed attempt does not disprove an earlier confirmed execution. |

---

## Why SQL Injection Remains "Potential"

In WebGuard AI, a SQL injection finding **never transitions to `confirmed` automatically**. Even if a probe triggers a distinct SQLite, MySQL, or PostgreSQL syntax error in the response, its status remains `potential`.

### Design Rationale:
1. **Safety & Non-Destructive Operation:** Confirming SQL injection beyond doubt requires active exploitation—such as extracting data (`UNION SELECT`), triggering sleep delays (`pg_sleep`), or modifying tables. Active exploitation risks database corruption, data loss, or denial of service, which violates WebGuard AI's non-destructive design mandate.
2. **Error Disclosure vs. Exploitation:** A raw database error message in an HTTP response indicates information disclosure and poor error handling, but does not guarantee that the input parameter is vulnerable to unauthorized query alteration (e.g., if the error is caught by an ORM or safe abstraction layer).
3. **Audit Integrity:** Labeling SQL error disclosures as `potential` ensures security teams conduct safe, controlled manual inspection.

---

## How Headless Browser XSS Verification Works

Reflected XSS detection occurs in two stages:

### Stage 1: Fast HTTP Detection ([`tools/xss_detector.py`](tools/xss_detector.py))
- Sends a unique alphanumeric probe token (e.g., `WGXSSaab00a3ccb5d4a5bbf329b05b7bb11a5`).
- Analyzes whether the probe reflects in the response body.
- If reflected, sends a harmless HTML element probe:
  ```html
  <wg-probe data-token="WGXSSaab00a3ccb5d4a5bbf329b05b7bb11a5"></wg-probe>
  ```
- If the unescaped tag is recognized in the HTML response, flags an `HTML_INJECTION_INDICATOR` as `potential`.

### Stage 2: Headless Browser Execution ([`tools/browser_verifier.py`](tools/browser_verifier.py))
- Launches a fresh, isolated Playwright headless Chromium process.
- Implements context-wide request interception:
  - Navigation is strictly confined to the authorized target origin.
  - Subresource requests (images, scripts, styles) to external origins or unapproved ports are immediately aborted with `route.abort()`.
  - Service workers and background web workers are disabled.
- Injects a harmless execution marker payload:
  ```javascript
  <script>window.__wg_executed = true;</script>
  ```
- Evaluates whether `window.__wg_executed === true` inside the page context after load.
- If execution is detected:
  - `marker_executed: true` is reported.
  - Status is upgraded to `confirmed`.
  - Classification is set to `REFLECTED_XSS`.
  - Effective severity is upgraded to `HIGH`.

---

## Evidence Redaction and Sanitization

Captured HTTP requests and responses frequently contain sensitive developer secrets or session credentials. Before any evidence is persisted to the database or submitted to an LLM provider:

- **Redaction Policy:** Query parameters, POST form fields, and header values containing sensitive keywords (`password`, `passwd`, `secret`, `token`, `session`, `api_key`, `apikey`, `authorization`, `credential`) are automatically scrubbed and replaced with `"[REDACTED]"`.
- **Zero Raw HTML Injection:** Evidence payloads are stored as escaped JSON or plain text. In both the frontend console and generated HTML audit reports, all evidence strings are rendered as plain text nodes, completely preventing captured exploit payloads from executing in the auditor's browser.
