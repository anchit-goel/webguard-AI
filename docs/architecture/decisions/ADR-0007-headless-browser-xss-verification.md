# ADR-0007: Headless Chromium XSS Execution Verification

## Status
Accepted

## Context
Traditional vulnerability scanners often flag reflected XSS based purely on string matching: if a probe parameter reflects verbatim in the HTTP response text, it is flagged as an XSS vulnerability. However, in modern web applications, reflections often occur in safe contexts (e.g. inside a safely escaped JSON string or inside a `data-*` attribute without event handlers), meaning no JavaScript can actually execute. This produces high false-positive rates.

## Decision
Integrate a **headless Chromium browser engine** via Playwright ([`tools/browser_verifier.py`](tools/browser_verifier.py)) into the verification pipeline. A reflected HTML injection finding remains classified as `potential` until a real headless browser navigates to the page and confirms that a harmless JavaScript execution marker (`window.__wg_executed = true`) actually executes within the DOM context.

## Alternatives Considered
1. **HTML Parser / Heuristic Context Check (BeautifulSoup only):** Fast and lightweight, but cannot account for complex JavaScript DOM manipulation, browser-specific parsing quirks, or Content Security Policies.
2. **Executing Full Exploit Payloads (`alert(1)` / cookie exfiltration):** Rejected because noisy or destructive payloads can trigger alert popups or interfere with application state.

## Consequences & Trade-offs
### Positive:
- **Zero False-Positive Confirmation:** A finding is only upgraded to `confirmed` and `REFLECTED_XSS` when execution is physically proven in an actual browser DOM.
- **Auditable Evidence:** The report contains proof of execution verified in a real browser engine.

### Negative:
- **Resource Overhead:** Headless Chromium requires ~180MB of browser binaries and substantial RAM/CPU compared to simple HTTP GET requests.
- **Budget Capped:** Browser verification is strictly metered (default: 3 attempts per scan).
