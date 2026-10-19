# Security Tools Engine Reference

> **In this page:** Exhaustive technical reference for all 10 security assessment tools registered in WebGuard AI, detailing their implementation modules, input/output contracts, detection mechanics, limits, and failure modes.  
> **Audience:** Security engineers, tool developers, and auditors.

---

## Tool Engine Overview

All active security assessment tools reside in the [`tools/`](tools/) directory. They are synchronous Python functions wrapped by [`backend/agent/registry.py`](backend/agent/registry.py), which enforces rate pacing, scope boundaries, and evidence persistence.

```mermaid
flowchart TD
    Registry[backend.agent.registry.ToolRegistry] --> Scope[tools.scope.RequestPolicy]
    
    subgraph Reconnaissance [Reconnaissance & Surface Mapping]
        Registry --> Nmap[1. nmap_scan]
        Registry --> HTTP[2. http_analysis]
        Registry --> TLS[3. tls_analysis]
        Registry --> Endpoints[4. endpoint_discovery]
        Registry --> Routes[5. route_verification]
        Registry --> Params[6. parameter_discovery]
    end

    subgraph Detection [Vulnerability Detection & Verification]
        Registry --> XSS[7. test_reflected_xss]
        Registry --> SQLi[8. test_sql_injection]
        Registry --> Verify[9. verify_finding]
        Registry --> Finish[10. finish_assessment]
    end
```

---

## 1. `nmap_scan`

- **Module:** [`tools/nmap_scanner.py`](tools/nmap_scanner.py)
- **Function:** `scan_target(target, port=3000)`
- **Purpose:** Executes a targeted TCP connect port scan against the target's specific port to verify host reachability, port state (open/closed/filtered), and service banner details.
- **Inputs:**
  - `port` (int, default: target URL port or 80/443).
- **Execution Limits:** Fixed 120-second timeout; executes `nmap -sT -sV -p <port> -oX - <ip>`.
- **Output:** XML parsed into dictionary containing port state, service name, product, version, and raw command output.
- **Failure Modes:** If the `nmap` binary is not found in the system `PATH`, returns an explicit `status: "error"` without halting the scan.

---

## 2. `http_analysis`

- **Module:** [`tools/http_analyzer.py`](tools/http_analyzer.py)
- **Function:** `analyze_http(target)`
- **Purpose:** Analyzes HTTP response headers, cookie configurations, CORS headers, and server disclosure banners.
- **Inputs:**
  - `endpoint_id` (UUID or null): If null, targets the root canonical URL; otherwise targets a discovered endpoint.
- **Findings Generated:**
  - `MISSING_SECURITY_HEADER` (`LOW`): Missing CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, or HSTS.
  - `COOKIE_SECURITY` (`LOW`): Missing `Secure`, `HttpOnly`, or `SameSite` attributes on `Set-Cookie` headers.
  - `SERVER_HEADER_DISCLOSURE` (`LOW` / `INFO`): Version digits exposed in `Server` or `X-Powered-By` headers.
  - `INSECURE_CORS` (`LOW`): Overly permissive `Access-Control-Allow-Origin: *`.
- **Execution Limits:** Single GET request and one OPTIONS request.

---

## 3. `tls_analysis`

- **Module:** [`tools/tls_analyzer.py`](tools/tls_analyzer.py)
- **Function:** `analyze_tls(target, ca_file=None)`
- **Purpose:** Connects to an authorized HTTPS target, verifies certificate validity, cipher suite, negotiated TLS protocol, and expiration dates.
- **Inputs:**
  - `origin_index` (int): Index into the immutable `scan.scope["origins"]` array pointing to an authorized `https://` origin.
- **Execution Limits:** Python `ssl` socket handshake; 10-second connection timeout.
- **Failure Modes:** Returns explicit error records if the certificate is expired, untrusted, or has hostname mismatches.

---

## 4. `endpoint_discovery`

- **Module:** [`tools/endpoint_discovery.py`](tools/endpoint_discovery.py)
- **Function:** `discover_endpoints(target, max_pages=30)`
- **Purpose:** Crawls internal application pages to extract same-origin links (`<a href>`), script tags (`<script src>`), and client-side JavaScript route candidates.
- **Inputs:** Target URL.
- **Execution Limits:** Bounded to `limits.discovery_pages` (default: 30 pages). Strict GET requests only.
- **Output:** Returns discovered `endpoints`, `route_candidates`, and `js_parameter_candidates`.

---

## 5. `route_verification`

- **Module:** [`tools/endpoint_discovery.py`](tools/endpoint_discovery.py)
- **Function:** `verify_route_candidates(target, candidates, max_checks=20)`
- **Purpose:** Verifies speculative API route candidates identified in client-side JavaScript bundles by issuing lightweight HEAD/GET requests.
- **Inputs:**
  - Candidate list from `endpoint_discovery`.
- **Execution Limits:** Bounded to `limits.route_checks` (default: 20 checks).

---

## 6. `parameter_discovery`

- **Module:** [`tools/parameter_discovery.py`](tools/parameter_discovery.py)
- **Function:** `discover_parameters(target, endpoints, route_candidates=None, js_parameter_candidates=None)`
- **Purpose:** Extracts input parameters from URL query strings and HTML `<form>` inputs across discovered endpoints.
- **Inputs:** List of discovered endpoints.
- **Form Handling:**
  - Query parameters and `GET` form fields are registered as testable `ObservedInput` items.
  - `POST`, `PUT`, and `DELETE` forms are recorded with `skip_reason = "Skipped non-GET form"` to prevent destructive state changes.

---

## 7. `test_reflected_xss`

- **Module:** [`tools/xss_detector.py`](tools/xss_detector.py)
- **Function:** `test_reflected_xss(target, parameter)`
- **Purpose:** Tests an observed GET parameter for reflected HTML injection vulnerabilities.
- **Detection Mechanics:**
  1. Issues baseline request.
  2. Injects unique alphanumeric canary token: `WGXSS<hash>`.
  3. Checks for reflection in response body.
  4. Injects harmless custom HTML tag: `<wg-probe data-token="WGXSS<hash>"></wg-probe>`.
  5. Inspects HTML response context (element body vs attribute).
- **Findings Generated:**
  - `HTML_INJECTION_INDICATOR` (`MEDIUM`, status: `potential`).

---

## 8. `test_sql_injection`

- **Module:** [`tools/sqli_detector.py`](tools/sqli_detector.py)
- **Function:** `test_sql_injection(target, parameter)`
- **Purpose:** Tests an observed GET parameter for SQL syntax and database error indicators.
- **Detection Mechanics:**
  1. Issues baseline request and captures status and body.
  2. Injects SQL quote probe: `'`.
  3. Evaluates differential response for newly introduced database error patterns across SQLite, MySQL, PostgreSQL, Oracle, and Microsoft SQL Server.
- **Findings Generated:**
  - `SQL_INJECTION_INDICATOR` (`MEDIUM`, status: `potential`).
  - Stays strictly `potential`; destructive database exploitation is prohibited.

---

## 9. `verify_finding`

- **Modules:** [`tools/finding_verifier.py`](tools/finding_verifier.py) & [`tools/browser_verifier.py`](tools/browser_verifier.py)
- **Function:** `verify_finding(target, finding, browser_verify=False)`
- **Purpose:** Validates and reproduces previously identified potential findings.
- **Browser Execution Verification:**
  - When `browser_verify=True` is requested for an `HTML_INJECTION_INDICATOR`, launches a fresh Playwright headless Chromium instance.
  - Evaluates whether the probe executes harmless JavaScript (`window.__wg_executed = true`).
  - If executed, transitions finding to `status: "confirmed"`, `severity: "HIGH"`, and `classification: "REFLECTED_XSS"`.

---

## 10. `finish_assessment`

- **Module:** [`backend/agent/loop.py`](backend/agent/loop.py)
- **Purpose:** Concludes the assessment loop once all eligible tool coverage has been completed.
- **Inputs:**
  - `summary` (str): Grounded factual overview referencing only existing findings and evidence.
  - `coverage_explanation` (str): Explanation of attempted, skipped, and unavailable checks.
- **Effects:**
  - Calculates final Policy v1 score and overall risk.
  - Compiles coverage limitations.
  - Transitions scan status to `completed` (or `partial` if limitations occurred).
