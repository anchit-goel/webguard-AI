# Testing Guide

> **Audience**: Contributors, QA engineers, and security reviewers  
> **Source of Truth**: `tests/`, `frontend/src/**/*.test.tsx`, `backend/agent/provider.py` (`ScriptedProvider`)

This guide covers running, authoring, and understanding automated test suites in WebGuard AI across backend services, security tools, agent orchestration, and frontend user interface components.

---

## 1. Test Architecture Overview

WebGuard AI maintains 100% test independence from external cloud services. No active LLM tokens, external network connections, or live browser processes are consumed during unit testing:

| Layer | Runner | Test Count | Test Doubles & Strategies |
| :--- | :--- | :--- | :--- |
| **Backend Core & API** | `pytest` | 67 tests | In-memory SQLite (`sqlite:///:memory:`), FastAPI `TestClient` |
| **Agent Reasoning** | `pytest` | Included | `ScriptedProvider` (deterministic pre-programmed decision sequence) |
| **Security Tools** | `pytest` | Included | Local loopback mock servers, simulated raw HTTP sockets |
| **Browser XSS Verification** | `pytest` | Included | Mocked Playwright page/dialog event listeners |
| **Frontend UI** | `vitest` | 28 tests | React Testing Library, mock service workers, jsdom |

---

## 2. Running Backend Tests

Backend tests are executed using `pytest` inside the Python virtual environment:

```bash
# Activate virtual environment
source .venv/bin/activate

# Run all backend tests
pytest -v

# Run with coverage report
pytest --cov=backend --cov=tools tests/
```

### Running Specific Test Modules

```bash
# Test agent loop and decision cycle
pytest tests/test_agent_loop.py -v

# Test deterministic Policy v1 scoring
pytest tests/test_scoring.py -v

# Test loopback security scope enforcement
pytest tests/test_security_scope.py -v

# Test headless browser XSS detection
pytest tests/test_xss_detector.py -v
```

---

## 3. Running Frontend Tests

Frontend tests run using Vitest and React Testing Library:

```bash
cd frontend

# Run test suite once
npm test -- --run

# Run in watch mode for development
npm test

# Generate test coverage report
npm run test:coverage
```

---

## 4. Test Doubles & Deterministic Execution

### Deterministic Agent Double: `ScriptedProvider`

To test multi-step Observe-Plan-Act loops without unpredictable LLM token calls, tests inject `ScriptedProvider` from `backend/agent/provider.py`:

```python
from backend.agent.provider import ScriptedProvider
from backend.agent.loop import run_scan

def test_full_agent_workflow(db_session, test_scan_id):
    # Pre-program the exact decisions the test agent will take
    scripted_choices = [
        {"name": "nmap_scan", "arguments": {}},
        {"name": "http_analysis", "arguments": {"endpoint_id": None}},
        {"name": "endpoint_discovery", "arguments": {}},
        {"name": "finish_assessment", "arguments": {
            "summary": "Completed test scan",
            "coverage_explanation": "All tools executed successfully"
        }}
    ]
    provider = ScriptedProvider(scripted_choices)
    
    result = run_scan(
        scan_id=test_scan_id,
        factory=lambda: db_session,
        settings=test_settings,
        should_cancel=lambda: False,
        provider=provider
    )
    
    assert result["status"] == "completed"
```

### In-Memory Database Isolation

Tests create isolated SQLite databases per test function via standard Pytest fixtures:

```python
@pytest.fixture
def db_session():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        yield session
    finally:
        session.close()
```

---

## 5. Adding New Tests

When contributing features:
1. **New Tools**: Add tests under `tests/test_<tool_name>.py` asserting budget checking, timeout handling, and fingerprint generation.
2. **New Endpoints**: Add API tests under `tests/test_api.py` asserting authentication, authorization, request schema validation, and HTTP error envelopes.
3. **Frontend Components**: Place `.test.tsx` files adjacent to the component under `frontend/src/components/`.
