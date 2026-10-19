# Adding a Security Tool

> **Audience**: Contributors, tool authors, and security researchers  
> **Source of Truth**: `backend/agent/registry.py`, `backend/agent/loop.py`, `tools/`

This guide explains how to develop and integrate a new security analysis tool into WebGuard AI. All tools are executed through a strictly grounded architecture: **the LLM supplies trusted database record IDs, never arbitrary URLs or raw injection payloads**.

---

## 1. Grounded Architecture Constraints

Before writing code, understand the safety constraints enforced by `backend/agent/registry.py`:

```
┌─────────────────────────────────────────────────────────────┐
│                    LLM Agent Reasoning                      │
└─────────────────────────────────────────────────────────────┘
                               │
            Passes record UUID │ (e.g., input_id="abc-123")
                               ▼
┌─────────────────────────────────────────────────────────────┐
│             ToolRegistry._load(scan_id, ...)                │
│  - Verifies UUID exists in DB for this specific scan        │
│  - Extracts pre-validated canonical URL & parameter name    │
│  - Asserts origin is in immutable scan.scope["origins"]     │
└─────────────────────────────────────────────────────────────┘
                               │
            Dispatches to tool │ with RequestPolicy active
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                   Tool Function (tools/)                    │
│  - Wrapped in use_policy(policy)                            │
│  - Network requests automatically count toward budget       │
│  - Loopback-only enforcement strictly applied               │
└─────────────────────────────────────────────────────────────┘
```

1. **Grounded Arguments**: The LLM must select from database records created during discovery. It cannot invent targets.
2. **Request Budgeting**: All HTTP traffic must inherit `tools.scope.use_policy()`. Exceeding scan limits raises `BudgetExceeded`.
3. **Loopback Guardrails**: Requests outside `127.0.0.1` or `localhost` trigger `ScopeViolation`.
4. **Deterministic Findings**: Output findings must generate SHA-256 fingerprints to ensure deduplication.

---

## 2. Step 1: Implement the Tool in `tools/`

Create a new standalone module under `tools/` (e.g., `tools/cors_analyzer.py`). The tool should accept trusted parameters, execute network checks using `urllib` or standard HTTP clients, and return a dictionary with a `status` field:

```python
"""CORS misconfiguration analyzer. Implements tools/cors_analyzer.py"""

import urllib.request
from tools.scope import ScopeViolation, get_current_policy

def analyze_cors(url: str) -> dict:
    policy = get_current_policy()
    # Pacing and budget decrement are handled automatically by policy.check_and_charge()
    if policy:
        policy.charge_request()

    req = urllib.request.Request(
        url,
        headers={
            "Origin": "http://evil.local",
            "User-Agent": "WebGuardAI-Scanner/1.0"
        }
    )
    
    findings = []
    try:
        with urllib.request.urlopen(req, timeout=5) as response:
            acao = response.headers.get("Access-Control-Allow-Origin")
            acac = response.headers.get("Access-Control-Allow-Credentials")
            
            if acao == "http://evil.local" or acao == "*":
                findings.append({
                    "type": "CORS_MISCONFIGURATION",
                    "name": "Permissive CORS Origin Reflection",
                    "severity": "medium",
                    "status": "potential",
                    "endpoint": url,
                    "parameter": "Origin",
                    "evidence": f"Access-Control-Allow-Origin: {acao}",
                    "cwe": "CWE-942",
                    "remediation": "Restrict Access-Control-Allow-Origin to trusted origins and never reflect arbitrary Origin headers with credentials."
                })
        return {"status": "success", "findings": findings}
    except Exception as exc:
        return {"status": "error", "message": str(exc), "findings": []}
```

---

## 3. Step 2: Register Tool in `backend/agent/registry.py`

Open `backend/agent/registry.py` and register the tool schema, argument validation, and execution handler.

### 1. Declare Allowed Arguments
Add the tool's parameter names to `TOOL_ARGUMENTS`:

```python
TOOL_ARGUMENTS = {
    # ... existing tools ...
    "cors_analysis": {"endpoint_id"},
}
```

### 2. Add Dispatch Branch
In `ToolRegistry.execute()`:

```python
from tools.cors_analyzer import analyze_cors

# Inside ToolRegistry.execute():
elif name == "cors_analysis":
    result = analyze_cors(url)
```

---

## 4. Step 3: Present Tool in Agent Options (`backend/agent/loop.py`)

For the LLM to select the new tool, update `_options()` in `backend/agent/loop.py`. This method defines when the tool is eligible based on scan progression:

```python
# In backend/agent/loop.py:
def _options(self, scan_id: int) -> list[dict]:
    options = []
    # ...
    # Add cors_analysis for discovered GET endpoints
    for endpoint in discovered_endpoints:
        if endpoint.method == "GET" and not endpoint.analyzed_cors:
            options.append({
                "action": "cors_analysis",
                "endpoint_id": endpoint.id,
                "label": f"Analyze CORS on {endpoint.url}"
            })
    return options
```

---

## 5. Step 4: Write Unit Tests

Add unit test coverage in `tests/test_cors_analyzer.py` verifying:
1. Tool respects `RequestPolicy` budget limits.
2. Tool identifies vulnerable `Access-Control-Allow-Origin` headers.
3. Tool handles connection timeouts gracefully.
4. Tool outputs valid finding schemas.

Run tests:
```bash
pytest tests/test_cors_analyzer.py
```
