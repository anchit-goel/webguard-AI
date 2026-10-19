# The Agentic Reasoning Loop

> **In this page:** A technical deep-dive into WebGuard AI's agent loop (`backend/agent/loop.py`), detailing how the agent progresses through the 5-phase cycle (Observe → Plan → Act → Analyze → Decide), how preconditions are enforced in Python code, how state is compacted, and how hallucinations are prevented.  
> **Audience:** Developers, AI engineers, and security auditors.

---

## The 5-Phase Assessment Cycle

At the core of WebGuard AI is a stateful assessment loop governed by the `run_scan()` function in [`backend/agent/loop.py`](backend/agent/loop.py). Rather than delegating unrestricted autonomy to an LLM, the system structures the agent's behavior into five deterministic phases:

```mermaid
flowchart TD
    Start([Start Scan]) --> Observe[1. Observe<br>Query DB for endpoints, findings, inputs, and executed tools]
    Observe --> Gate{2. Compute Eligible Actions<br>_options: Code-enforced prerequisites}
    Gate -->|Action choices available| Plan[3. Plan<br>Provider decides next tool call + rationale]
    Plan --> Validate{Validate Choice against Options}
    Validate -->|Valid Choice| Act[4. Act<br>Execute tool via ToolRegistry with RequestPolicy]
    Validate -->|Invalid Choice| Retry[Record blocked action & retry]
    Retry --> Gate
    Act --> Analyze[5. Analyze<br>Normalize tool output, persist evidence, update finding status]
    Analyze --> Decide{Decide Next Phase}
    Decide -->|Pending options exist| Observe
    Decide -->|finish_assessment selected| Finish[Complete Scan & calculate score]
    Finish --> End([Terminal State])
```

### 1. Observe
At the beginning of each iteration, the agent inspects the database to compile the current assessment state:
- All discovered endpoints and their HTTP status codes.
- All observed input parameters (query parameters and HTML form fields).
- All persisted findings and their current severity/status.
- History of recent tool executions and outcomes.
- Request budget used versus total budget allocated.

### 2. Plan (Precondition Gating)
Before consulting the LLM planner, the backend executes `_options(db, scan)`. This function calculates the **strict mathematical set of permissible next actions**. The LLM is never allowed to execute arbitrary actions; it must choose exactly one option from this pre-filtered list.

### 3. Act
The chosen tool is invoked through [`backend/agent/registry.py`](backend/agent/registry.py):
- Tool arguments are validated against strict Pydantic schemas.
- The active [`tools.scope.RequestPolicy`](tools/scope.py) monitors every outbound HTTP request, ensuring rate limits and origin boundaries are strictly respected.
- Tool executions are recorded in the database with microsecond start and end timestamps.

### 4. Analyze
When a tool finishes execution:
- Raw tool dictionaries are normalized into structured data models.
- Any security indicators found are extracted and assigned stable fingerprints.
- Evidence records are stripped of sensitive values (e.g., passwords or session tokens) and persisted.

### 5. Decide
The loop updates the scan's state and advances sequence numbers. If unfinished injection checks or unverified high-severity findings remain, the agent returns to the **Observe** phase to pick the next logical target. Once all eligible security tools have completed their planned coverage, the `finish_assessment` action becomes available.

---

## Code-Enforced Prerequisites and Guardrails

A fundamental design decision of WebGuard AI is that **preconditions are enforced in code, not in prompt instructions**. The function `_options()` in `backend/agent/loop.py` guarantees the following rules:

| Prerequisite | Enforced Rule in Code | Rationale |
|---|---|---|
| **Reconnaissance First** | `nmap_scan`, `http_analysis`, and `endpoint_discovery` must be attempted before deep crawling. | Establishing host status, baseline headers, and initial links is required before targeting endpoints. |
| **Route Verification Gate** | `route_verification` is only offered if `endpoint_discovery` produced `route_candidates`. | Prevents attempting to verify speculative API routes when none were discovered. |
| **Parameter Discovery Gate** | `parameter_discovery` is only offered after `endpoint_discovery` has completed. | Inputs cannot be extracted until pages and forms have been crawled. |
| **Input Testing Gate** | `test_reflected_xss` and `test_sql_injection` require an existing `ObservedInput.id`. | Prevents the model from fabricating non-existent parameter names or testing untrusted external URLs. |
| **Verification Gate** | `verify_finding` requires an existing `Finding.id` with status `potential` and severity `CRITICAL`, `HIGH`, or `MEDIUM`. | Low-severity informational findings do not consume browser verification budgets. |
| **Browser Budget Gate** | `browser_verify=True` is only permitted for `HTML_INJECTION_INDICATOR` findings and while total browser attempts are below `limits.browser_attempts` (default: 3). | Headless browser execution is computationally expensive and strictly metered. |
| **Completion Gate** | `finish_assessment` is **only** offered when `options` contains no remaining unattempted security tools. | The agent cannot prematurely terminate an assessment while actionable tests remain unperformed. |

---

## Compact State Serialization

LLM context windows and latency must be carefully managed. The function `_compact_state()` in `backend/agent/loop.py` reduces thousands of lines of raw HTML and HTTP payloads into a concise JSON payload:

```json
{
  "target": "http://127.0.0.1:3001/",
  "allowed_origins": ["http://127.0.0.1:3001"],
  "requests_used": 12,
  "request_limit": 300,
  "observed_endpoints": [
    {"id": "ep-1", "url": "http://127.0.0.1:3001/unsafe", "status_code": 200}
  ],
  "observed_inputs": [
    {"id": "inp-1", "url": "http://127.0.0.1:3001/unsafe", "parameter": "q", "source": "query", "method": "GET", "skip_reason": null}
  ],
  "findings": [
    {"id": "fnd-1", "type": "HTML_INJECTION_INDICATOR", "name": "Unescaped HTML reflection", "severity": "MEDIUM", "status": "potential"}
  ],
  "recent_tool_results": [
    {"name": "test_reflected_xss", "status": "success", "error": "", "finding_count": 1}
  ],
  "allowed_actions": [
    {"name": "verify_finding", "arguments": {"finding_id": "fnd-1", "browser_verify": true}}
  ]
}
```

---

## Grounded Summary Enforcement

To prevent the LLM from inventing fake vulnerabilities or non-existent evidence in the final report, `backend/agent/loop.py` implements the `_grounded()` validator:

```python
UUID_RE = re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.I)

def _grounded(text: str, db: Session, scan_id: str) -> bool:
    identifiers = set(UUID_RE.findall(text))
    if not identifiers:
        return True
    allowed = set(db.scalars(select(Finding.id).where(Finding.scan_id == scan_id)))
    allowed.update(db.scalars(select(Evidence.id).where(Evidence.scan_id == scan_id)))
    return identifiers <= allowed
```

If the agent mentions any UUID in its summary that does not exist in that scan's persisted `Finding` or `Evidence` tables, the backend rejects the completion with a `RuntimeError("Provider summary referenced nonexistent evidence")`.

---

## Provider Architecture

WebGuard AI decouples the reasoning engine from specific LLM vendors via the `backend.agent.provider` interface:

- **`OpenAIProvider`:** Implements OpenAI function-calling using the official `openai` Python SDK. Tools are converted to strict OpenAI tool schemas, requiring structured function arguments.
- **`GeminiProvider`:** Connects directly to Google's Gemini models (such as `gemma-4-26b-a4b-it` or `gemini-2.5-flash`) via the REST API with structured JSON output enforcement (`responseMimeType: "application/json"`).
- **`AutonomousHeuristicProvider`:** A zero-API-key local autonomous planner that uses a rule-based priority matrix (`nmap_scan` → `http_analysis` → `endpoint_discovery` → `parameter_discovery` → `test_reflected_xss` → `test_sql_injection` → `verify_finding` → `finish_assessment`). This allows developers to run complete live assessments offline.
- **`ScriptedProvider`:** A deterministic test double used by the automated test suite to verify agent branching logic without network dependencies.
