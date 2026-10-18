# Person 1 — Done Work and Implementation Handoff

**Project:** WebGuard AI  
**Owner of this component:** Person 1 — Security / Pentesting Engine  
**Primary reader:** Person 2 — Agentic AI / Backend  
**Implementation reviewed and tests rerun:** 18 October 2026

This is the single implementation handoff for Person 1's work in this repository. It describes the code that exists, how to run it, the interfaces Person 2 can integrate, and the limitations that still need work. Features described as pending are not implemented. Update this file whenever a tool interface, finding format, restriction, or verification behavior changes.

The project specification is the requirements baseline; it is not evidence that every requested feature exists. This document distinguishes the current implementation from those requirements. The source links below make each implementation claim traceable.

## 1. What has been delivered

Person 1 has built a working local security engine, a command-line assessment runner, controlled demonstration applications, and automated tests. The engine performs actual network requests and security checks, returns structured Python dictionaries, and can save a combined JSON assessment.

The latest validation for this handoff passed **35 tests** on **Windows with Python 3.13.3**. This includes real HTTP labs, TLS handshakes, and headless Chromium verification. The full-runner test mocks Nmap and TLS; these 35 tests do not constitute a fresh live Nmap assessment or macOS validation.

| Person 1 responsibility in specification section 34 | Implemented behavior | Coverage boundary |
| --- | --- | --- |
| Nmap integration | TCP connect scan, service/version detection, XML parsing | One caller-selected port per call; loopback IPs only |
| HTTP scanner | GET response inspection and OPTIONS inspection | Analyzes one supplied URL per call |
| Endpoint discovery | HTML links, script references, JavaScript route candidates, bounded route checks | Static parsing; no browser-driven application crawl |
| Security header analysis | CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, HTTPS-only HSTS | Primarily checks presence; does not evaluate policy effectiveness |
| Cookie analysis | Secure, HttpOnly, SameSite attributes from separate Set-Cookie headers | Only cookies set by the inspected response; Secure absence is flagged only on HTTPS |
| TLS analysis | Verified handshake, negotiated protocol/cipher, certificate details and expiry | One handshake; no enumeration of all supported protocols/ciphers |
| XSS detection | Marker reflection and HTML-element injection indicators; optional browser execution verification | GET inputs; limited reflection contexts and one browser payload |
| SQL injection detection | Baseline/quote response comparison and new database-error indicators | GET inputs; potential indicators, without database extraction or confirmed SQL exploitation |
| Evidence generation | Per-tool evidence, normalized findings, IDs, summary counts, JSON report | No database, evidence archive, scan history, or HTML/PDF report generator |

Supporting work also includes parameter discovery, bounded input selection, finding rechecks, local HTTP/HTTPS labs, and a small FastAPI starter.

**The AI agent has not been implemented in this component.** The assessment runner uses a fixed sequence. Person 2 can reuse the individual functions to implement agent-selected actions, assessment state, verification decisions, persistence, and prioritization.

## 2. Repository map

### Security engine

| File | Purpose |
| --- | --- |
| [tools/__init__.py](tools/__init__.py) | Empty package initializer; import functions from their individual modules |
| [tools/scope.py](tools/scope.py) | Shared local-URL checks, exact-origin comparison, and request pacing |
| [tools/nmap_scanner.py](tools/nmap_scanner.py) | Controlled Nmap execution and XML-to-dictionary conversion |
| [tools/http_analyzer.py](tools/http_analyzer.py) | HTTP, headers, cookies, CORS indicators, server disclosure, OPTIONS |
| [tools/tls_analyzer.py](tools/tls_analyzer.py) | TLS connection and certificate verification |
| [tools/endpoint_discovery.py](tools/endpoint_discovery.py) | HTML/JavaScript discovery and API-route checking |
| [tools/parameter_discovery.py](tools/parameter_discovery.py) | Query parameters, form fields, and JavaScript parameter candidates |
| [tools/input_testing.py](tools/input_testing.py) | Select supported inputs and aggregate detector results |
| [tools/sqli_detector.py](tools/sqli_detector.py) | SQL injection/error-disclosure indicators |
| [tools/xss_detector.py](tools/xss_detector.py) | Reflection and harmless HTML-element injection checks |
| [tools/finding_verifier.py](tools/finding_verifier.py) | Recheck supported finding types; optionally request browser verification |
| [tools/browser_verifier.py](tools/browser_verifier.py) | Headless Chromium execution-marker check |
| [tools/run_assessment.py](tools/run_assessment.py) | Fixed assessment workflow, finding normalization, CLI report saving |

### Integration, demonstration, and dependencies

| File | Purpose |
| --- | --- |
| [backend/main.py](backend/main.py) | FastAPI starter exposing HTTP analysis and Nmap only |
| [requirements.txt](requirements.txt) | Main Python dependencies |
| [demo/requirements.txt](demo/requirements.txt) | Certificate-generation dependency; not a replacement for root requirements |
| [demo/xss_lab.py](demo/xss_lab.py) | Threaded HTTP lab with HTML, JSON, cookie, and SQL routes |
| [demo/sqlite_examples.py](demo/sqlite_examples.py) | Safe/unsafe SQL examples using a fresh in-memory database |
| [demo/check_cookies.py](demo/check_cookies.py) | Prints weak/configured cookie comparison |
| [demo/check_sqli.py](demo/check_sqli.py) | Prints unsafe/parameterized SQL comparison |
| [demo/check_verification.py](demo/check_verification.py) | Demonstrates SQL recheck and HTML browser verification |
| [demo/tls_certificates.py](demo/tls_certificates.py) | Generates a disposable local CA and server certificate/key |
| [demo/https_lab.py](demo/https_lab.py) | Separate local HTTPS service |
| [demo/check_tls.py](demo/check_tls.py) | Tests HTTPS using the explicit lab CA file |
| [results/assessment.json](results/assessment.json) | Latest saved CLI assessment; overwritten by the next CLI assessment |
| [.gitignore](.gitignore) | Excludes `.venv/`, Python caches, and generated `demo/.tls/` files |

The existing [README.md](README.md) is a short introduction. Its opening claim that browser-based execution is absent is outdated. Browser verification now exists as an optional call. Some verifier docstrings also describe older behavior; sections 7 and 11 below document the actual implementation and its limits.

## 3. How the pieces work together

The command-line runner follows this sequence:

```text
Target URL
  -> Validate local target and choose target port
  -> Nmap scan of that one port
  -> HTTP/header/cookie inspection of the supplied URL
  -> TLS attempt against the HTTPS form of the target
  -> HTML/JavaScript endpoint discovery
  -> Check up to 20 API route candidates
  -> Discover query parameters and HTML form fields
  -> Select up to 10 supported GET endpoint/parameter pairs
  -> SQL indicator tests for selected inputs
  -> Reflection/HTML injection tests for selected inputs
  -> Combine and normalize findings
  -> Build severity/status counts
  -> CLI writes results/assessment.json
```

Verification is a separate branch:

```text
Existing finding
  -> Person 2 selects it for verification
  -> verify_finding(...)
  -> Optional Chromium check for a reproduced HTML indicator
  -> Separate verification result
  -> Person 2 validates and stores the result/status decision
```

`run_assessment()` does not call `verify_finding()` and does not launch Chromium. Calling the Python function returns a report and prints progress; only its command-line entry point writes `results/assessment.json`.

HTTP analysis runs once on the supplied target. Discovering a cookie-setting page does not automatically run cookie analysis on it. Call `analyze_http()` on that page explicitly when needed.

## 4. Setup and checking from a fresh virtual environment

### 4.1 Prerequisites

- Python: the existing setup guidance targets 3.11 or later; this handoff was tested with 3.13.3.
- Nmap: install separately and make `nmap` available on `PATH`.
- Chromium for Playwright: install using the command below; installing the Python package alone is insufficient.
- Run project commands from the repository root, where `tools/`, `demo/`, and `requirements.txt` are located.

Root dependencies are `beautifulsoup4`, `cryptography==50.0.2`, `fastapi`, `playwright==1.64.0`, `requests`, and `uvicorn[standard]`. Only cryptography and Playwright have exact versions in the current file; there is no complete dependency lockfile.

### 4.2 Windows PowerShell

Open a terminal in the project root. Create the virtual environment once:

```powershell
py -m venv .venv
```

Install dependencies and the browser:

```powershell
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m playwright install chromium
nmap --version
```

These commands use the virtual environment directly, so activation and PowerShell execution-policy changes are unnecessary. Reuse an existing working `.venv` rather than recreating it for each check. Playwright's browser binaries normally live in the user's Playwright cache, separately from the Python virtual environment.

Run the tests:

```powershell
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v
```

At this handoff, the result is `Ran 35 tests` followed by `OK`. The tests start and stop their own temporary local services; the demonstration servers do not need to be running.

### 4.3 HTTP demonstration: two terminals

In terminal A, start the lab and leave it running:

```powershell
.\.venv\Scripts\python.exe -m demo.xss_lab
```

It listens at `http://127.0.0.1:3001/`. In terminal B, run these separately:

```powershell
.\.venv\Scripts\python.exe -m demo.check_cookies
.\.venv\Scripts\python.exe -m demo.check_sqli
.\.venv\Scripts\python.exe -m demo.check_verification
.\.venv\Scripts\python.exe -m tools.run_assessment --target http://127.0.0.1:3001
```

| Check | Expected behavior |
| --- | --- |
| Cookie comparison | `/cookies/weak` reports missing HttpOnly and SameSite; `/cookies/secure` has no cookie finding |
| SQL comparison | `/sql/unsafe` produces a potential SQL/error-disclosure indicator; `/sql/safe` has no finding |
| Verification demo | SQL remains `potential`; the lab's unsafe HTML page can return browser verification `confirmed` |
| Full assessment | Selects four GET inputs: `/unsafe`, `/safe`, `/sql/unsafe`, `/sql/safe`, each with `q`; one HTML indicator and one SQL indicator |
| Saved report | Appears at `results/assessment.json`; contains additional HTTP/TLS observations, so total findings exceed the two input findings |

The demo check scripts print results; they do not append verification or cookie-check results to the saved assessment. Finding totals can vary with the inspected response and environment. Check the relevant tool's status and evidence instead of relying on a fixed total.

To inspect the saved report in PowerShell:

```powershell
$report = Get-Content .\results\assessment.json -Raw | ConvertFrom-Json
$report.summary | ConvertTo-Json -Depth 5
$report.input_selection | ConvertTo-Json -Depth 5
$report.findings | Select-Object type, endpoint, severity, status
```

An application such as the earlier local target on port 3000 can also be scanned:

```powershell
.\.venv\Scripts\python.exe -m tools.run_assessment --target http://127.0.0.1:3000
```

That application must already be running. It is separate from the included port-3001 lab. The runner defaults to port 3000 when `--target` is omitted. A JavaScript application may yield route candidates but no supported GET inputs; the current runner then skips the input detectors instead of inserting a hard-coded search endpoint.

### 4.4 HTTPS demonstration: separate service

In terminal A:

```powershell
.\.venv\Scripts\python.exe -m demo.https_lab
```

In terminal B:

```powershell
.\.venv\Scripts\python.exe -m demo.check_tls
```

The HTTPS service listens at `https://127.0.0.1:3443/`. The check supplies `demo/.tls/ca.pem` explicitly and should report `status: success`, `certificate_verified: true`, and `trust_source: custom_ca_file`. The negotiated TLS version/cipher depends on the environment.

Certificates are generated when missing. The normal server certificate lasts 30 days. If expired, stop the HTTPS server and restart with:

```powershell
.\.venv\Scripts\python.exe -m demo.https_lab --renew
```

Generated files are `ca.pem`, `server.pem`, and `server-key.pem` under ignored `demo/.tls/`. The CA private key is not saved, and no certificate is installed in the operating system trust store. The HTTPS lab is a plain test service; it does not duplicate the HTTP lab's unsafe/safe routes.

The assessment runner does not accept `ca_file` or discover the separate HTTPS port. Scanning HTTP port 3001 makes its TLS step try HTTPS on port 3001, not port 3443. Use `demo.check_tls` or `analyze_tls(..., ca_file=...)` to test the trusted HTTPS lab.

Stop either lab with **Ctrl+C** in its own terminal.

### 4.5 macOS handoff

The corresponding environment commands are:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m playwright install chromium
nmap --version
.venv/bin/python -B -m unittest discover -s tests -v
```

Use `.venv/bin/python` in place of the Windows interpreter path for the remaining commands. Nmap must be installed separately. **macOS execution has not been validated in this handoff.** No Dockerfile or Docker Compose configuration exists in the reviewed repository.

## 5. Python interfaces available to Person 2

All these functions are synchronous. Most return plain dictionaries that can be serialized with `json.dumps()`. There is no shared Pydantic tool-result schema. Some validation failures return fewer keys, and not all unexpected exceptions are caught, so callers should validate arguments and handle exceptions.

| Import module | Function signature | Main returned data |
| --- | --- | --- |
| `tools.nmap_scanner` | `scan_target(target, port=3000)` | `target`, `status`, `hosts`, `error` |
| `tools.http_analyzer` | `analyze_http(target)` | `status`, target/response URL, HTTP status, `checks`, `cookies`, `findings`, `error` |
| `tools.http_analyzer` | `analyze_cookies(response)` | Tuple `(cookie_checks, findings)`; accepts a Requests response, not a URL |
| `tools.tls_analyzer` | `analyze_tls(target, ca_file=None)` | TLS/certificate data, or an error/blocked/not-configured result |
| `tools.endpoint_discovery` | `discover_endpoints(target, max_pages=30)` | Visited endpoints, scripts, route and JavaScript parameter candidates, counts |
| `tools.endpoint_discovery` | `verify_route_candidates(target, candidates, max_checks=20)` | `candidate_count`, `checked`, `results`, `status` |
| `tools.parameter_discovery` | `discover_parameters(target, endpoints, route_candidates=None, js_parameter_candidates=None)` | `parameters_found`, `parameters`, `status` |
| `tools.input_testing` | `run_discovered_tests(target, parameters, max_inputs=10)` | Selected/skipped inputs and aggregated SQL/XSS results |
| `tools.sqli_detector` | `test_sql_injection(target, parameter)` | Raw detector result, findings, observations, baseline/probe metadata |
| `tools.xss_detector` | `test_reflected_xss(target, parameter)` | Raw reflection result, context, findings, request/probe metadata |
| `tools.finding_verifier` | `verify_finding(target, finding, browser_verify=False)` | Verification outcome, proposed final finding status, evidence/reason |
| `tools.browser_verifier` | `verify_xss_in_browser(target, parameter, timeout_ms=5000)` | Browser verification outcome, marker execution, test URL and HTTP status |
| `tools.run_assessment` | `normalize_findings(findings)` | New normalized finding list with generated IDs |
| `tools.run_assessment` | `run_assessment(target)` | Combined assessment dictionary; also prints progress |

Supply full local HTTP/HTTPS URLs for web tools, preferably using `127.0.0.1` consistently. `scan_target()` takes a bare loopback IP and integer port; it does not accept a URL or the string `localhost`. The runner converts `localhost` to `127.0.0.1` for its Nmap call.

### 5.1 Nmap details

The subprocess uses a fixed argument list equivalent to:

```text
nmap -sT -sV -T3 -p <port> -oX - <loopback-IP>
```

There is no shell-command string or caller-supplied Nmap argument list. The subprocess timeout is 120 seconds. Valid ports are integers from 1 through 65535. Nmap must be discoverable through `PATH`.

Each host has `addresses`, `status`, and `ports`. Port records include `port`, `protocol`, `state`, `service`, `service_method`, `product`, and `version`.

`service_method: table` indicates a port-table label; a label such as `ppp` is not proof that the HTTP application is actually PPP. Preserve `service_method` and null product/version values in the backend. The module returns `completed` or `failed`, rather than the `success`/`error` vocabulary of most HTTP tools.

### 5.2 HTTP and cookie details

`analyze_http()` performs one GET and an OPTIONS request. It records the returned HTTP status even for an error page. An HTTP 500 response can therefore coexist with tool `status: success`: the request completed and was inspected.

Header checks cover CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, and HSTS on HTTPS. They do not parse CSP directives or validate header values. A present header is not necessarily an effective policy. Missing X-Frame-Options is reported independently of any CSP `frame-ancestors` policy.

Additional checks:

- HTTPS use is determined from the response URL. Redirects are disabled; HTTP-to-HTTPS redirect correctness is not assessed.
- Digits in the Server header produce a possible version-disclosure finding.
- CORS values are recorded. Wildcard origin together with credentials set to true produces a configuration indicator; no cross-origin browser exploit is demonstrated.
- OPTIONS records `Allow` and `Access-Control-Allow-Methods`; listed methods are not exercised as destructive requests.

Cookie records contain `name`, `secure`, `httponly`, `samesite`, and `missing_attributes`. Values of cookies are not included in these records. `analyze_cookies()` reads separate Set-Cookie headers through the response's raw header interface. If that interface is unavailable, it returns no cookie records.

Missing Secure is only flagged on HTTPS. Missing HttpOnly or SameSite is flagged without determining the cookie's purpose. SameSite values, cookie prefixes, domain/path scope, and browser acceptance are not validated. An empty cookie list means that no cookies were inspected from that response.

### 5.3 Endpoint discovery and route checking

The crawler visits up to 30 URLs by default, following same-origin HTML links and collecting script references. It records URL, method, HTTP status, content type, response size, and query parameters where available. Individual failed requests can appear inside an overall successful discovery result.

Same-origin script content is searched for route strings and query/parameter patterns. The script parsing cutoff is 2,000,000 bytes, checked after the body is downloaded. This is not a streaming download limit. Routes and JavaScript parameter names are candidates and may contain noise, incomplete paths, or third-party references.

`verify_route_candidates()` checks up to 20 sorted `/api/` or `/rest/` candidates by GET. Its classifications are:

| Classification | Current meaning |
| --- | --- |
| `api_like_json_response` | Response declares JSON; this check precedes HTTP-status classification |
| `access_restricted` | Non-JSON response with 401 or 403 |
| `server_error_investigate` | Non-JSON server error, status 500 or above |
| `html_response_check_for_fallback` | HTML response; may be an application fallback page |
| `other_response` | Other received response |
| `request_failed` | Request raised a handled network exception |

Always inspect `status_code` as well as classification. A JSON 401 or JSON 500 is classified as API-like; it is not thereby successful or accessible. A 500 response alone does not establish a vulnerability. The runner currently creates server-error review findings only for `server_error_investigate` results.

### 5.4 Parameter discovery and input selection

Discovery extracts query names, including blank query values, and named `input`, `textarea`, and `select` fields from HTML forms. It preserves form method and resolves the action URL. It also records query names from route candidates and parameter names found in JavaScript.

An observed form parameter looks like:

```json
{
  "url": "http://127.0.0.1:3001/unsafe",
  "parameter": "q",
  "source": "html_form",
  "method": "GET"
}
```

JavaScript records can instead contain `source_url` and omit `method`. Their `url` identifies the script where the name was found; it does not establish an API endpoint accepting that parameter.

`run_discovered_tests()` selects only candidates meeting all these conditions:

1. Source is `query` or `html_form`.
2. Method is GET; an absent method defaults to GET.
3. URL has exactly the target's scheme and network location.
4. Parameter name is nonempty.
5. The URL/parameter pair has not already been selected.
6. The input limit, default 10, has not been reached.

All other candidates are listed in `skipped_inputs` with a reason. POST forms, JavaScript-only names, and unverified route candidates are not automatically probed. Other form values, hidden tokens, login state, and multi-step workflows are not reconstructed.

Each detector aggregation has `status`, `inputs_attempted`, `results`, and flattened `findings`. Status is `skipped` with no selected inputs, `success` when all tool calls report success, `error` when none do, or `partial` for a mixture. This status does not indicate whether vulnerabilities exist.

### 5.5 SQL indicator behavior

The detector replaces the tested query parameter while preserving other query parameters. It sends a baseline value of `webguardtest`, followed by the quote-bearing value `webguardtest'`.

It records response codes, content types, sizes, response differences, and database-error strings newly present in the probe. A response difference alone is an observation. New database-error strings produce a `SQL_INJECTION_INDICATOR` with severity MEDIUM and confidence 0.6. A new server error without a recognized database-error string can produce a LOW indicator with confidence 0.3.

Both findings remain `potential`. The tool does not perform database extraction, time-based testing, boolean-condition confirmation, or POST testing. Confidence values are fixed heuristics, not measured probabilities.

### 5.6 Reflection and HTML indicator behavior

The first request sends a unique text marker. If it is reflected in an HTML response, a second request sends a harmless custom HTML element containing that marker. A parser checks whether the element is present outside a defined set of inert contexts.

Relevant output values include:

| `reflection_context` | Meaning |
| --- | --- |
| `not_reflected` | Initial marker was not found, or no completed test has established reflection; also inspect `tested` and `status` |
| `non_html_response` | Marker was reflected in a non-HTML response, such as JSON |
| `probe_non_html_response` | The HTML-element probe received a non-HTML response |
| `no_html_element_detected` | Reflection did not create the recognized active HTML element |
| `html_element_injection` | Supplied custom element was recognized outside the parser's blocked contexts |

The last case produces `HTML_INJECTION_INDICATOR`, severity MEDIUM, confidence 0.5, status `potential`. JSON reflection, encoded HTML, and tested inert contexts do not produce this finding. `reflected: true` alone is not an XSS finding. This detector does not execute JavaScript.

### 5.7 TLS behavior

`analyze_tls()` requires HTTPS, or adds that scheme when omitted. It performs certificate validation using the default trust configuration or a supplied `ca_file`. Successful output includes `tls_version`, `cipher`, `certificate_verified`, `trust_source`, and a certificate object with subject, issuer, expiry, days remaining, and expired flag.

Certificate validation errors return `certificate_verified: false`, `error_type: certificate_verification_failed`, a verification code, and error text. Untrusted, expired, and address-mismatched certificates are tested rejection cases. They do not return the same complete certificate data as a successful handshake.

The specific TLS wrong-version error is classified as `not_configured`, suggesting an HTTP-only service on that tested port. Other handshake/network failures return `error`. Neither outcome proves that the host has no HTTPS service on another port. No protocol/cipher policy rating is implemented.

## 6. Report and finding data contracts

### 6.1 Combined assessment keys

| Key | Contents |
| --- | --- |
| `target` | Assessment target URL |
| `nmap_scan` | Raw Nmap result |
| `http_analysis` | Raw HTTP/header/cookie analysis |
| `tls_analysis` | Raw TLS result |
| `endpoint_discovery` | Crawler output and candidates |
| `route_verification` | Bounded API-route checks |
| `parameter_discovery` | Discovered parameter records |
| `input_selection` | `selected_inputs` and `skipped_inputs` |
| `sqli_analysis` | Aggregation with per-input results and findings |
| `xss_analysis` | Aggregation with per-input results and findings |
| `summary` | `total_findings`, `by_severity`, `by_status` |
| `total_findings` | Same finding count, repeated at top level |
| `findings` | Combined normalized findings |

There is no top-level scan status, scan ID, schema version, timestamp, duration, risk score, agent trace, or verification result. Person 2 must supply scan lifecycle metadata and inspect individual tool failures. A saved report is possible even when a tool failed.

Current `sqli_analysis` and `xss_analysis` contain a `results` list. Earlier reports shared during development used a single raw detector result in these positions. Integrations should use the current shape and should not assume an old saved report follows it.

### 6.2 Normalized finding fields

| Field | Representation and meaning |
| --- | --- |
| `finding_id` | First 12 hexadecimal characters of a SHA-256 identity hash |
| `type` | Machine-oriented category such as `SQL_INJECTION_INDICATOR` |
| `name` | Human-readable check/finding name |
| `severity` | Uppercase severity; current summary buckets are CRITICAL, HIGH, MEDIUM, LOW, INFO |
| `confidence` | Numeric heuristic confidence |
| `endpoint` | Absolute URL for many configuration findings; path only for SQL/HTML findings |
| `parameter` | Tested input name, or null |
| `evidence` | String or structured object; preserve its original structure |
| `description` | Interpretation of the observation |
| `recommendation` | Suggested review/remediation |
| `status` | Finding status, separate from tool execution status |

`normalize_findings()` fills missing fields and computes an ID from `type`, `endpoint`, `parameter`, and `name`, joined by `|`. It does not deduplicate, validate all field types, or include a scan ID. Path-only findings on different targets can receive the same ID. Store an independent database key and scan association rather than treating this ID as globally unique.

Raw detector findings generally have no `finding_id`, and some omit `parameter`. Normalize them before storing them as the common finding model. SQL/HTML findings retain only the endpoint path, so preserve the original tool-call URL and full query context separately for faithful verification.

### 6.3 Finding types and default interpretation

| Type | Source | Default status |
| --- | --- | --- |
| `MISSING_SECURITY_HEADER` | HTTP analyzer | `potential` |
| `COOKIE_SECURITY` | HTTP analyzer | `potential` |
| `SERVER_HEADER_DISCLOSURE` | HTTP analyzer | `potential` |
| `CORS_MISCONFIGURATION_INDICATOR` | HTTP analyzer | `potential` |
| `SQL_INJECTION_INDICATOR` | SQL detector | `potential` |
| `HTML_INJECTION_INDICATOR` | Reflection detector | `potential` |
| `HTTPS_NOT_CONFIGURED` | Runner, when TLS returns `not_configured` | `informational` |
| `SERVER_ERROR_REVIEW` | Runner, for selected route-error classifications | `needs_review` |

The runner does not convert every TLS failure or Nmap observation into a finding. Keep the raw sections available to the agent and UI.

Finding statuses used across detection and verification are `potential`, `confirmed`, `false_positive`, `informational`, and `needs_review`. Tool statuses such as `success`, `failed`, `partial`, or `skipped` describe execution, not vulnerability certainty. Verification has its own `verification_status` field.

Specification compatibility requires explicit mapping: the specification calls informational severity `INFORMATIONAL`, while this engine uses `INFO`. The engine also adds the `needs_review` finding status. Agree on these names before defining database enums or frontend filters.

## 7. Finding verification: implemented behavior and caveats

`verify_finding()` checks that the target is local and the finding endpoint resolves to the same origin. It returns a separate dictionary; it does not modify the original finding or the saved report.

| Input finding | Recheck | Returned proposed status |
| --- | --- | --- |
| `SQL_INJECTION_INDICATOR` with parameter | Run SQL detector again | Remains `potential`, whether reproduced or not |
| `HTML_INJECTION_INDICATOR` with parameter | Run reflection detector again | Remains `potential` without browser execution verification |
| Same HTML indicator with `browser_verify=True` | If reproduced, run Chromium check | `confirmed` if the unique JavaScript marker executes; otherwise `potential` |
| `MISSING_SECURITY_HEADER` | Repeat HTTP analysis and match type/name | `confirmed` when matched; currently `false_positive` when not matched |
| `COOKIE_SECURITY` | Repeat HTTP analysis and match type/cookie name | `confirmed` when matched; currently `false_positive` when not matched |
| Other types | No verifier implemented | `status: unsupported`, `verification_status: not_run` |

Successful recheck responses include `status`, `verification_status`, `final_finding_status`, `reason`, and `verification_evidence`. Validation failures and unsupported cases have smaller shapes. Verification states include `reproduced`, `not_reproduced`, `confirmed`, and `not_run`.

**Known error-handling gap:** non-browser recheck branches can return outer `status: success` even if the nested detector/HTTP call failed. Header/cookie checks can consequently propose `false_positive` after a network error. Inspect `verification_evidence.status`, its error, and HTTP response context before accepting a transition. Failure or non-reproduction alone should not be treated as proof of a false positive. Cookie matching also does not compare the exact missing attributes.

Browser verification launches a fresh headless Chromium instance, inserts a script assigning a unique marker to a page variable, navigates to the test URL, and checks that marker after DOMContentLoaded. It does not reuse the user's logged-in browser profile. Confirmation establishes execution for that request/context; it does not test every XSS context. Delayed execution and contexts incompatible with the single script payload may be missed.

**Known browser-scope gap:** the code validates the starting URL only. It does not intercept browser requests, block redirects, or block external subresources. Despite the current docstring, redirect prevention is not implemented for Chromium. The provided local lab supports the demonstration; browser verification needs request-level scope enforcement before being exposed as a generally scoped agent tool. Loading a page also runs its own scripts.

Browser verification does not rename the finding type, raise severity, change confidence, save evidence, or update summary counts. Person 2 owns the workflow that records and presents a verified finding with its supporting evidence.

## 8. How Person 2 should integrate the engine

### 8.1 Small runnable Python example

With the included HTTP lab running, the following illustrates detection, normalization, and separate optional verification:

```python
import json

from tools.finding_verifier import verify_finding
from tools.run_assessment import normalize_findings
from tools.xss_detector import test_reflected_xss

target = "http://127.0.0.1:3001"
detection = test_reflected_xss(target + "/unsafe", "q")

if detection.get("status") != "success":
    raise RuntimeError(detection.get("error") or "Detection failed")

findings = normalize_findings(detection.get("findings", []))
for finding in findings:
    verification = verify_finding(target, finding, browser_verify=True)
    print(json.dumps({
        "finding": finding,
        "verification": verification,
    }, indent=2))
```

This example is for the provided lab and leaves storage/status decisions to the caller. It does not merge verification into `results/assessment.json`. The scope and error-handling limitations in section 7 still apply.

For a basic full assessment integration:

```python
from tools.run_assessment import run_assessment

report = run_assessment("http://127.0.0.1:3001")
findings = report["findings"]
```

### 8.2 Agent/backend responsibilities still to implement

1. Define a controlled tool registry with explicit argument schemas around the functions in section 5. The agent should choose these functions rather than construct shell commands.
2. Validate target scope, authorization, input types, and scan limits before each action. Reconcile the current modules' inconsistent local-host validation.
3. Create scan state: target, endpoints, candidate inputs, tests completed/pending, findings, errors, and verification records.
4. Implement the observe/plan/act/analyze/decide loop. The static runner is useful as a baseline or smoke test, but it does not satisfy agent-driven decision-making by itself.
5. Run blocking network/Nmap/browser work in an appropriate worker or background job. Do not call these synchronous functions directly on an asynchronous event loop; the browser helper uses Playwright's synchronous API.
6. Store tool-call arguments, raw results, timestamps, errors, and evidence alongside normalized findings. Preserve full URLs and the original source of each parameter.
7. Apply verification transitions only after checking successful evidence collection. Retain initial findings and verification history separately.
8. Add deterministic risk scoring, prioritization, action logs, scan history, progress reporting, and database-backed API routes.
9. Coordinate the final data contract with Person 3 for findings, trace, risk display, and reports.

There is no agent memory, LLM integration, database persistence, job queue, cancellation, structured progress stream, risk-score function, or report-rendering function in the reviewed engine. The SQLite used by the demo is test target data, not the project's scan database.

### 8.3 Existing FastAPI starter

Start it from the project root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Interactive API documentation is at `http://127.0.0.1:8000/docs`.

| Route | Current behavior |
| --- | --- |
| `GET /` | Health-style response identifying the running API |
| `POST /api/http-analysis` | Requires authorization flag; always analyzes `http://127.0.0.1:3000` for an allowed target |
| `POST /api/nmap-scan` | Requires authorization flag; scans the requested loopback IP on default port 3000; maps `localhost` to `127.0.0.1` |

Request example:

```json
{
  "target": "127.0.0.1",
  "authorized": true
}
```

Accepted target strings are exactly `127.0.0.1`, `localhost`, and `::1`; full URLs are rejected. Missing/false authorization returns HTTP 403, and a disallowed target returns HTTP 400. The API cannot currently select port 3001 or run the complete assessment/verification workflow.

The HTTP route may return HTTP 200 containing tool `status: error`, because the analyzer returns its errors as data. The Nmap route converts `status: failed` into HTTP 500. Person 2 should standardize that behavior. The boolean authorization field is a confirmation flag, not user authentication or a stored authorization record.

## 9. Included demonstration application

The HTTP lab binds to `127.0.0.1:3001` and uses `ThreadingHTTPServer`, allowing idle browser connections without blocking all subsequent checks.

| Route | Behavior |
| --- | --- |
| `/` | Forms/links used for discovery; intentionally lacks security headers |
| `/unsafe?q=...` | Reflects the supplied input into HTML without encoding |
| `/safe?q=...` | HTML-escapes the input before reflection |
| `/json?q=...` | Returns the input as JSON |
| `/cookies/weak` | Sets a dummy cookie without the tested protections |
| `/cookies/secure` | Sets a dummy cookie with Secure, HttpOnly, and SameSite=Lax |
| `/sql` | Forms for the two SQL test endpoints |
| `/sql/unsafe?q=...` | Builds a SQL query using string interpolation and exposes SQLite errors |
| `/sql/safe?q=...` | Uses a bound query parameter |

SQL examples create a fresh in-memory SQLite database per call, seed sample products, and enable query-only mode before the lookup. No persistent application database or user data is required. One sample name contains an apostrophe so the tests can show correct parameterized handling.

The cookie comparison checks response attributes. A Secure attribute on the HTTP lab's cookie is not proof that a browser accepts or transmits that cookie in every HTTP environment.

## 10. Validation evidence

Command executed for this document:

```text
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v
Ran 35 tests in 15.963s
OK
```

| Test file | Count | Main coverage |
| --- | --- | --- |
| [tests/test_browser_verifier.py](tests/test_browser_verifier.py) | 4 | Unsafe page executes marker, safe page does not, integrated verifier confirms, external starting URL rejected |
| [tests/test_cookie_analyzer.py](tests/test_cookie_analyzer.py) | 4 | Weak/configured/no-cookie cases and simulated HTTPS with separate Set-Cookie headers |
| [tests/test_finding_verifier.py](tests/test_finding_verifier.py) | 5 | SQL/HTML reproduction remains potential, cookie configuration confirmation, outside-origin rejection, unsupported type |
| [tests/test_input_testing.py](tests/test_input_testing.py) | 7 | Input filtering/limits, empty candidates, visible tool failure, form methods/blank queries, parameter replacement, Nmap port argument, live-lab runner integration |
| [tests/test_sqli_detector.py](tests/test_sqli_detector.py) | 4 | Unsafe SQL indicator, safe SQL despite response differences, apostrophe handling, pre-existing error suppression |
| [tests/test_tls_analyzer.py](tests/test_tls_analyzer.py) | 5 | Trusted local TLS, untrusted CA, expired certificate, address mismatch, invalid target |
| [tests/test_xss_detector.py](tests/test_xss_detector.py) | 6 | Form discovery, encoded/inert/JSON reflection, idle connection handling, unsafe HTML remains potential |

The runner integration test uses real HTTP discovery and input detectors against an ephemeral lab, while mocking Nmap and TLS. Nmap argument selection is tested with a mocked subprocess. Separate TLS tests perform real TLS connections, and browser tests use installed Chromium.

The saved `results/assessment.json` was also inspected. At handoff it targets port 3001, contains four selected GET inputs, and has eight findings: four MEDIUM, three LOW, and one INFO; seven are potential and one is informational. This is an existing saved artifact, not a fresh full Nmap scan performed while writing this document. Optional browser verification is not included in it.

The suite does not yet cover all header/CORS cases, all crawler behavior, browser redirect/subresource scope, verifier network-error transitions, malformed inputs across every tool, FastAPI integration, concurrency, or macOS. Passing tests establish the listed behavior, not complete coverage of the project specification.

## 11. Current restrictions and remaining engineering gaps

### 11.1 Limits actually implemented

| Area | Current limit/control |
| --- | --- |
| Target scope | Localhost/loopback starting targets; exact accepted forms differ by module |
| Origin comparison | Exact scheme and network-location string equality; aliases/default ports are not normalized |
| Nmap | One port, fixed arguments, 120-second subprocess timeout |
| HTTP analyzer | GET timeout 10 seconds; OPTIONS timeout 5 seconds |
| Crawler and parameter page fetches | 5-second request timeout |
| SQL and reflection probes | 10-second request timeout per request |
| TLS | Socket timeout 5 seconds |
| Discovery | Default 30 visited pages; route verification default 20 candidates |
| Input testing | Default 10 unique supported URL/parameter pairs |
| Request pacing | 0.1-second pause after calls using `paced_request()` |
| Requests redirects | Explicitly disabled in the HTTP, discovery, parameter, and detector request paths |
| Browser navigation | Default timeout 5,000 ms; accepted timeout range 1–15,000 ms |

These timeouts are per operation, not a total scan deadline. Pacing applies to HTTP analysis, parameter refetching, and SQL/reflection probes. It does not apply to the crawler, route verification, Nmap, TLS, or browser traffic, and it is not a shared rate limit across parallel scans. Browser navigation timeout is not a complete browser-job timeout.

Shared scope helpers accept localhost or loopback IP literals, but SQL/reflection detectors currently accept only the hostnames `127.0.0.1`, `localhost`, and `::1`. Nmap accepts loopback IP literals but does not add the IPv6 `-6` option. Consistent IPv6 support is therefore not established. Prefer `127.0.0.1` for the demonstrated workflow.

These checks are application-level validation, not a complete network sandbox: browser redirects/subresources are not restricted, localhost resolution is not pinned, and Requests' environment proxy behavior has not been disabled.

### 11.2 Remaining work, separated by purpose

| Gap | Why it matters / next work |
| --- | --- |
| Browser request scope | Enforce allowed destinations for navigation, redirects, and subresources; test those cases before relying on browser verification scope |
| Verifier error propagation | Distinguish failed evidence collection from non-reproduction; avoid false-positive transitions on errors; match cookie evidence precisely |
| Finding identity and request context | Preserve target/full URL, query context, and scan association; avoid cross-target ID collisions and incomplete rechecks |
| Shared scope and rate controls | Unify hostname/port validation and redirects, address IPv6 behavior, and apply a scan-wide request budget/rate limit |
| HTTP coverage | HTTP-to-HTTPS redirect assessment, deeper policy checks, and response-specific cookie coverage are incomplete |
| TLS integration | Expose explicit CA/HTTPS-target configuration where needed; current runner and HTTP/browser tools do not propagate the lab CA |
| Discovery depth | JavaScript candidates need endpoint association; authenticated, POST, dynamic DOM, and multi-step flows are not implemented |
| Result schemas | Add validation/versioning and consistent execution errors; agree on INFO/INFORMATIONAL and needs_review mappings |
| Verification persistence | Save verification evidence and status history; runner currently saves detection results only |
| Platform validation | Run on macOS and prepare/test the eventual deployment packaging |
| Person 2 platform work | Agent loop, state/memory, jobs, DB, complete API, authorization records, audit logs, prioritization/risk scoring |
| Person 3 integration | Dashboard, progress, trace views, finding presentation, report rendering, deployment integration |

The first rows are engine/integration work still requiring coordination; they should not be represented as completed simply because the lab demonstration passes. This handoff does not claim a completion percentage or production readiness.

## 12. Common problems and their meaning

| Symptom | Check/action |
| --- | --- |
| `No module named tools` | Run from the project root using `python -m tools.run_assessment`, with the appropriate virtual-environment interpreter |
| Nmap not found | Install Nmap, make its executable available on PATH, and verify `nmap --version` in the same terminal |
| Nmap service is `ppp` or another unexpected label | Inspect `service_method`; a table label is not a verified application identity |
| Port-3001 connection refused/read timeout | Confirm the lab is running, keep its terminal open, and check for an old server process |
| New lab routes return 404 or the verification demo raises `IndexError` | Restart the lab after code changes; `demo.check_verification` assumes findings exist and indexes the first finding without checking errors |
| Browser executable is missing | Run the virtual environment's `python -m playwright install chromium` |
| TLS is `not_configured` for port 3000/3001 | Those services may be HTTP-only; test the separate port-3443 service with `demo.check_tls` |
| Local TLS certificate is rejected | Use the explicit lab CA through `demo.check_tls`; renew expired certificates with `demo.https_lab --renew` |
| `reflected: true` with empty findings | Inspect context: encoded HTML or JSON reflection need not produce an HTML-injection indicator |
| SQL response changed but no finding exists | A response difference without new database-error/server-error evidence is only an observation |
| SQL/XSS aggregate is `skipped` | No supported observed GET parameters were selected; inspect discovery and skipped-input reasons |
| Report has no confirmed browser finding after verification demo | The demo prints a separate result; it does not update the saved assessment |
| FastAPI does not scan port 3001 | The starter routes are fixed to/default to port 3000; use Python tools/CLI until API target selection is implemented |

## 13. Handoff and maintenance checklist

Person 2 can begin integration once they can:

- Create the virtual environment, install dependencies/browser, and run the 35 tests.
- Run the local HTTP assessment and inspect selected inputs, per-input results, and normalized findings.
- Run the separate SQL/HTML verification demo and distinguish reproduction from browser confirmation.
- Run the HTTPS lab check with explicit CA trust.
- Identify which raw results are successful, failed, skipped, or incomplete before updating scan state.
- Account for the documented browser scope, verifier error handling, request-context, and schema gaps.

For future changes, update this document's review date, relevant function contracts, commands, result fields, known gaps, and test evidence together. Keep demonstrated behavior separate from intended features. Retain this file as the central Person 1 handoff rather than maintaining conflicting completion claims in separate notes.
