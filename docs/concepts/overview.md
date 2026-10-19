# System Overview and Core Concepts

> **In this page:** A comprehensive introduction to WebGuard AI, explaining what the platform does, why it was created, its target audience, a complete terminology glossary, and plain-English definitions of fundamental security concepts.  
> **Audience:** First-time visitors, developers, security auditors, academic reviewers.

---

## What is WebGuard AI?

**WebGuard AI** is an open-source, agentic web application security assessment and vulnerability analysis platform. It combines automated penetration testing tools with an autonomous AI reasoning loop to evaluate the security posture of local web applications.

Unlike traditional automated vulnerability scanners (DAST tools) that indiscriminately fire brute-force attack signatures, WebGuard AI deploys an **intelligent, bounded agent**. The agent acts as an automated penetration tester:

1. It **observes** the target's attack surface (open ports, HTTP response headers, cookie configurations, crawled routes, and input parameters).
2. It **plans** the next logical testing action based strictly on observed evidence rather than a rigid script.
3. It **acts** by invoking discrete, scoped security tools (such as port scanners, parameter extractors, and injection detectors).
4. It **analyzes** the tool output to differentiate between benign reflections, potential vulnerabilities, and server errors.
5. It **decides** whether a finding requires deeper investigation or active verification—such as launching a headless Chromium browser to prove JavaScript execution for reflected Cross-Site Scripting (XSS).
6. It computes an auditable **0–100 security score** under a deterministic heuristic policy and publishes a sanitized HTML audit report.

```mermaid
flowchart LR
    A[Target Application] --> B[WebGuard AI Engine]
    subgraph B [WebGuard AI Architecture]
        C[FastAPI REST API] --> D[Serial Assessment Worker]
        D --> E[Agentic Reasoning Loop]
        E <--> F[Validated Security Tools]
        E <--> G[LLM Planner Provider]
        F --> H[SQLite / PostgreSQL Storage]
        H --> I[Sanitized HTML Report]
    end
    B --> J[Neo-Brutalist Web UI]
```

---

## Why WebGuard AI Exists

Traditional automated security scanners suffer from two major pain points:

- **False-Positive Fatigue:** Generic signature scanners flag harmless reflections or generic database errors as critical vulnerabilities without verifying whether the vulnerability can actually be executed or exploited.
- **Inflexible Scripting:** Fixed-order scanning scripts either waste request budgets testing irrelevant parameters or miss contextual clues uncovered during reconnaissance.

WebGuard AI addresses these limitations through three architectural principles:

- **Agentic Orchestration without Tool Hallucination:** The Large Language Model (LLM) does not invent vulnerabilities, construct arbitrary shell commands, or hallucinate findings. The LLM acts strictly as a **planner**: it selects among a discrete set of schema-validated tools. All findings, network requests, and evidence records originate from real underlying Python tools.
- **Verification Before Confirmation:** Potential injection findings are not marked as confirmed based on text matching alone. A reflected HTML injection finding remains labeled as `potential` until a real headless browser executes the probe and confirms JavaScript execution. Similarly, SQL error disclosures remain `potential` because automated database exploitation is intentionally prohibited.
- **Strictly Bounded Local Execution:** WebGuard AI is engineered for safe academic research and local development. It is hard-coded to probe only loopback targets (`127.0.0.1` and `localhost`) under strict request limits, rate pacing, and execution timeouts.

---

## Target Audience

- **Application Developers:** Run comprehensive, automated security assessments against local microservices and staging builds before committing code to production.
- **Security Engineers & Penetration Testers:** Inspect the agent's live reasoning trace to observe how automated tools discover attack surfaces, fuzz input vectors, and verify vulnerabilities.
- **Academic Researchers & Students:** Study a production-grade implementation of agentic AI function-calling applied to practical offensive security, deterministic scoring, and vulnerability verification.

---

## Terminology Glossary

The following terms have precise, code-enforced meanings throughout WebGuard AI:

| Term | Definition | Code Representation |
|---|---|---|
| **Target** | An immutable configuration representing a web application to be tested, defined by submitted URL, canonical URL, and allowed origins. | `backend.models.Target` |
| **Scan** | A single execution of an assessment against a target, containing a lifecycle status, an immutable snapshot of scope and limits, and collected metrics. | `backend.models.Scan` |
| **Agent** | The orchestration engine (`backend/agent/loop.py`) that executes the Observe → Plan → Act → Analyze → Decide loop. | `run_scan()` |
| **Provider** | An adapter interface (`backend.agent.provider`) that translates assessment state into tool-selection decisions using an LLM or autonomous heuristic rules. | `OpenAIProvider`, `GeminiProvider`, `AutonomousHeuristicProvider` |
| **Tool** | A bounded, synchronous security testing module in `tools/` registered with strict input schemas in `backend.agent.registry.ToolRegistry`. | `nmap_scan`, `http_analysis`, `test_reflected_xss`, etc. |
| **Tool Execution** | An individual invocation of a tool with specific arguments, start/end timestamps, raw results, and evidence references. | `backend.models.ToolExecution` |
| **Observed Input** | A query parameter or HTML form field discovered by crawling, categorized by HTTP method and source. | `backend.models.ObservedInput` |
| **Finding** | A detected security weakness or vulnerability candidate, classified by severity, confidence, and verification status. | `backend.models.Finding` |
| **Evidence** | Raw HTTP request/response payloads, headers, or execution markers supporting a finding, with sensitive session tokens redacted. | `backend.models.Evidence` |
| **Verification** | An automated recheck or browser-based reproduction attempt executed to validate whether a finding is genuine. | `backend.models.Verification` |
| **Security Score** | A deterministic 0–100 integer score computed under Policy v1, reflecting the observed security posture of the target. | `backend.services.scoring` |
| **Scope Policy** | Code-enforced boundaries ensuring network requests never leave authorized target origins or exceed rate/request limits. | `tools.scope.RequestPolicy` |

---

## Security Fundamentals Primer

For non-security specialists, the following web security concepts are frequently referenced throughout the application and generated reports:

- **Reflected Cross-Site Scripting (XSS):** Occurs when an application receives user input in an HTTP request and immediately includes it in the unescaped HTML response. If an attacker can execute arbitrary JavaScript in the victim's browser, they can hijack user sessions or modify web page content.
- **SQL Injection (SQLi):** Occurs when untrusted user input is directly concatenated into a database query string instead of using parameterized queries, allowing attackers to manipulate database commands or disclose internal data.
- **Content Security Policy (CSP):** An HTTP response header that restricts the resources (scripts, images, stylesheets) the browser is allowed to load for a given page, serving as a primary defense against XSS.
- **HTTP Strict Transport Security (HSTS):** A response header (`Strict-Transport-Security`) informing browsers that the website must only be accessed over secure HTTPS connections, preventing SSL-stripping attacks.
- **Cross-Origin Resource Sharing (CORS):** A mechanism using HTTP headers to tell browsers whether a web application running at one origin has permission to access resources from a different origin.
- **Cookie Security Flags (`HttpOnly`, `Secure`, `SameSite`):** Attributes on `Set-Cookie` response headers that prevent JavaScript from stealing session cookies (`HttpOnly`), restrict cookie transmission to HTTPS (`Secure`), and prevent cross-site request forgery attacks (`SameSite`).
