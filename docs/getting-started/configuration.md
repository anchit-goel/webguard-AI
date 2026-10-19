# Configuration Reference

> **Audience**: Administrators, developers, and security operators  
> **Source of Truth**: `backend/config.py`, `backend/agent/limits.py`, `backend/agent/provider.py`, `.env.example`

WebGuard AI is configured using standard environment variables read at startup. You can place them in a `.env` file at the root of the project or supply them directly via your shell or container orchestrator.

---

## 1. Core Server & Database Settings

| Variable Name | Type | Default | Required | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DATABASE_URL` | String | `sqlite:///webguard.db` | No | SQLAlchemy connection URI. Supports SQLite (`sqlite:///path.db`) and PostgreSQL (`postgresql+psycopg://user:pass@host:5432/db`). |
| `FRONTEND_ORIGINS` | Comma-delimited list | `http://localhost:5173,http://127.0.0.1:5173` | No | Allowed origins for FastAPI CORS middleware. |
| `REPORT_DIR` | String | `reports` | No | Filesystem directory where generated HTML audit reports are saved. |
| `TLS_CA_FILE` | String (Path) | `""` (empty) | No | Optional absolute or relative path to a custom CA certificate bundle (e.g., for self-signed demo labs). |
| `ALLOWED_HTTPS_ORIGINS` | Comma-delimited list | `""` (empty) | No | Whitelist of HTTPS target origins permitted when scanning local TLS endpoints with custom certificates. |

---

## 2. LLM Provider Configuration

WebGuard AI supports three primary LLM provider backends via `backend/agent/provider.py`:

```
┌─────────────────────────────────────────────────────────────┐
│                    LLM_PROVIDER Selector                     │
└─────────────────────────────────────────────────────────────┘
          │                       │                     │
          ▼                       ▼                     ▼
     ["gemini"]              ["openai"]              ["local"]
  GeminiProvider           OpenAIProvider          LocalProvider
 (Google GenAI SDK)      (OpenAI / Azure API)   (Ollama / vLLM OpenAI-API)
```

| Variable Name | Type | Default | Allowed Values | Description |
| :--- | :--- | :--- | :--- | :--- |
| `LLM_PROVIDER` | String | `gemini` | `gemini`, `openai`, `local` | Active reasoning backend for the Observe-Plan-Act agent loop. |
| `LLM_MODEL` | String | `gemini-2.5-flash` | Provider-specific | Model identifier (e.g., `gemini-2.5-flash`, `gpt-4o-mini`, `mistral-nemo`). |
| `LLM_API_KEY` | String | `""` | Any valid API key | Authentication key for Google Gemini or OpenAI. Ignored if `LLM_PROVIDER=local`. |
| `LOCAL_LLM_URL` | String (URL) | `http://localhost:11434/v1` | HTTP URL | Base URL for OpenAI-compatible local inference servers (Ollama, vLLM, LM Studio). |

### Provider Setup Examples

#### Option A: Google Gemini (Recommended Default)
```dotenv
LLM_PROVIDER=gemini
LLM_MODEL=gemini-2.5-flash
LLM_API_KEY=AIzaSy...
```

#### Option B: OpenAI
```dotenv
LLM_PROVIDER=openai
LLM_MODEL=gpt-4o-mini
LLM_API_KEY=sk-proj-...
```

#### Option C: Local Inference (Ollama / vLLM)
```dotenv
LLM_PROVIDER=local
LLM_MODEL=llama3.1:8b
LOCAL_LLM_URL=http://localhost:11434/v1
```

---

## 3. Scan Safety & Policy Guardrails

To prevent denial-of-service against local servers and enforce strict containment, WebGuard AI applies hard-coded budget limits defined in `backend/agent/limits.py`. These limits can be overridden via environment variables:

| Variable Name | Type | Default | Hard Upper Bound | Description |
| :--- | :--- | :--- | :--- | :--- |
| `WEBGUARD_REQUESTS` | Integer | `60` | `200` | Maximum HTTP requests permitted across a single scan. Exceeding triggers abort. |
| `WEBGUARD_REQUESTS_PER_SECOND` | Float | `10.0` | `50.0` | Target request rate pacing. Tools sleep dynamically to prevent server saturation. |
| `WEBGUARD_DEADLINE_SECONDS` | Integer | `300` | `1800` | Hard scan timeout (5 minutes default). Incomplete scans transition to `timed_out`. |
| `WEBGUARD_DECISIONS` | Integer | `20` | `50` | Maximum reasoning iterations in the agent loop. |
| `WEBGUARD_INPUTS` | Integer | `25` | `100` | Maximum distinct query parameters fuzzed during input injection testing. |
| `WEBGUARD_DISCOVERY_PAGES` | Integer | `15` | `50` | Maximum distinct pages crawled during endpoint discovery. |
| `WEBGUARD_ROUTE_CHECKS` | Integer | `30` | `100` | Maximum endpoint path checks executed per scan. |
| `WEBGUARD_BROWSER_ATTEMPTS` | Integer | `5` | `15` | Maximum Playwright headless browser executions spawned per scan. |
| `WEBGUARD_RETRIES` | Integer | `2` | `5` | Maximum retry attempts for transient network or tool socket failures. |

---

## 4. Production Security Recommendations

When deploying WebGuard AI in a shared or production network:

1. **Keep Targets Loopback Only**: Never disable or bypass `validate_target_url()` in `backend/agent/scope.py`. WebGuard AI is intentionally restricted to `127.0.0.1` and `localhost`.
2. **Rotate Secrets Regularly**: Use strong, random passwords for database users and LLM provider credentials.
3. **Use Strong Passwords**: Ensure all operators create accounts with passwords exceeding 12 characters to leverage Argon2id resistance against GPU attacks.
4. **Enforce HTTPS Reverse Proxy**: Put Caddy or Nginx with a valid TLS certificate in front of FastAPI (port 8000) and Vite (port 5173).
