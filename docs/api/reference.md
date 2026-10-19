# REST API Reference

> **In this page:** Complete endpoint-by-endpoint reference for all 19 REST API routes in WebGuard AI, detailing paths, methods, authentication, request schemas, response models, and example curl commands.  
> **Audience:** Frontend engineers, API clients, and security integration developers.

---

## Table of Endpoints

| Category | Method | Path | Auth Required | Description |
|---|---|---|---|---|
| **Health** | `GET` | `/api/health` | No | System liveness probe. |
| **Authentication** | `POST` | `/api/auth/login` | No | Authenticate user and issue Bearer token. |
| | `POST` | `/api/auth/logout` | Yes | Invalidate the current session token. |
| | `GET` | `/api/auth/me` | Yes | Get current authenticated user profile. |
| **Targets** | `POST` | `/api/targets` | Yes | Create and canonicalize a new target URL. |
| | `GET` | `/api/targets` | Yes | List owned targets (paginated). |
| | `GET` | `/api/targets/{id}` | Yes | Get target details by ID. |
| **Scans** | `POST` | `/api/scans` | Yes | Queue a new security scan with authorization. |
| | `GET` | `/api/scans` | Yes | List scan history (paginated). |
| | `GET` | `/api/scans/{id}` | Yes | Get scan status, metrics, and score. |
| | `POST` | `/api/scans/{id}/cancel` | Yes | Request graceful cancellation of an active scan. |
| | `GET` | `/api/scans/{id}/endpoints` | Yes | List crawled endpoints and observed inputs. |
| | `GET` | `/api/scans/{id}/actions` | Yes | Incremental polling feed of agent actions. |
| **Findings** | `GET` | `/api/scans/{id}/findings` | Yes | List findings with severity and status filters. |
| | `GET` | `/api/findings/{id}` | Yes | Get detailed finding evidence and verification history. |
| **Dashboard** | `GET` | `/api/dashboard` | Yes | Get aggregate metrics, risk totals, and recent scans. |
| **Reports** | `POST` | `/api/scans/{id}/reports` | Yes | Compile an HTML audit report for a terminal scan. |
| | `GET` | `/api/scans/{id}/reports` | Yes | List generated report versions for a scan. |
| | `GET` | `/api/reports/{id}/download` | Yes | Download the standalone HTML report artifact. |

---

## 1. System Health

### `GET /api/health`
Checks whether the API server is operational.

- **Auth Required:** No
- **Response (200 OK):**
```json
{
  "status": "ok"
}
```

---

## 2. Authentication

### `POST /api/auth/login`
Authenticates with username and password, returning an opaque 12-hour bearer token.

- **Auth Required:** No
- **Request Body:**
```json
{
  "username": "analyst",
  "password": "yourpassword12"
}
```
- **Response (200 OK):**
```json
{
  "access_token": "cgfKgmgRytOeekkj7CwY1_jxFJ7_wRrfJG1r-4dpeRA",
  "token_type": "bearer",
  "expires_at": "2026-10-20T04:13:51.274127Z",
  "user": {
    "id": "ab989c26-698a-4745-a698-83a602f3d93a",
    "username": "analyst"
  }
}
```

---

### `POST /api/auth/logout`
Revokes the current session token immediately.

- **Auth Required:** Yes
- **Response (200 OK):**
```json
{
  "status": "ok"
}
```

---

### `GET /api/auth/me`
Returns the active user's identity.

- **Auth Required:** Yes
- **Response (200 OK):**
```json
{
  "id": "ab989c26-698a-4745-a698-83a602f3d93a",
  "username": "analyst"
}
```

---

## 3. Targets

### `POST /api/targets`
Registers a new target URL. Canonicalizes `localhost` to `127.0.0.1` and enforces loopback boundaries.

- **Auth Required:** Yes
- **Request Body:**
```json
{
  "url": "http://localhost:3001/",
  "allowed_origins": []
}
```
- **Response (201 Created):**
```json
{
  "schema_version": 1,
  "id": "0148df96-0dd7-4d26-896c-af39d2f6fd47",
  "submitted_url": "http://localhost:3001/",
  "canonical_url": "http://127.0.0.1:3001/",
  "allowed_origins": ["http://127.0.0.1:3001"],
  "tls_profile": null,
  "created_at": "2026-10-19T16:20:00Z"
}
```

---

### `GET /api/targets`
Lists all targets owned by the authenticated user.

- **Auth Required:** Yes
- **Query Parameters:** `limit` (int, default: 50), `offset` (int, default: 0)
- **Response (200 OK):**
```json
{
  "items": [
    {
      "schema_version": 1,
      "id": "0148df96-0dd7-4d26-896c-af39d2f6fd47",
      "submitted_url": "http://localhost:3001/",
      "canonical_url": "http://127.0.0.1:3001/",
      "allowed_origins": ["http://127.0.0.1:3001"],
      "tls_profile": null,
      "created_at": "2026-10-19T16:20:00Z"
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

---

## 4. Scans

### `POST /api/scans`
Queues a new assessment scan. Requires explicit confirmation of authorization (`authorized: true`).

- **Auth Required:** Yes
- **Request Body:**
```json
{
  "target_id": "0148df96-0dd7-4d26-896c-af39d2f6fd47",
  "authorized": true
}
```
- **Response (202 Accepted):**
```json
{
  "schema_version": 1,
  "id": "6f61fdef-2b3b-4077-8130-1bc361ec9a57",
  "target_id": "0148df96-0dd7-4d26-896c-af39d2f6fd47",
  "status": "queued",
  "stage": "queued",
  "created_at": "2026-10-19T16:28:05Z",
  "scope": {
    "url": "http://127.0.0.1:3001/",
    "origins": ["http://127.0.0.1:3001"],
    "tls_profile": null
  },
  "limits": {
    "requests": 300,
    "requests_per_second": 5,
    "browser_attempts": 3,
    "decisions": 60,
    "deadline_seconds": 600
  },
  "security_score": null,
  "overall_risk": "UNKNOWN",
  "provisional": true,
  "counts": {"findings": 0, "actions": 0, "endpoints": 0},
  "requests_used": 0
}
```

---

### `GET /api/scans/{id}`
Returns full scan details, execution timing, security score, and counts.

- **Auth Required:** Yes
- **Response (200 OK):**
```json
{
  "schema_version": 1,
  "id": "6f61fdef-2b3b-4077-8130-1bc361ec9a57",
  "target_id": "0148df96-0dd7-4d26-896c-af39d2f6fd47",
  "status": "completed",
  "stage": "completed",
  "security_score": 73.0,
  "overall_risk": "HIGH",
  "provisional": false,
  "finish_reason": "Assessment completed",
  "counts": {
    "findings": 23,
    "actions": 28,
    "endpoints": 5
  },
  "requests_used": 57,
  "started_at": "2026-10-19T16:28:05Z",
  "finished_at": "2026-10-19T16:28:19Z"
}
```

---

### `POST /api/scans/{id}/cancel`
Requests graceful cancellation of a running scan.

- **Auth Required:** Yes
- **Response (200 OK):** Returns the updated `ScanView` object with `cancel_requested: true`.

---

### `GET /api/scans/{id}/endpoints`
Returns crawled endpoints and discovered query/form inputs.

- **Auth Required:** Yes
- **Response (200 OK):**
```json
{
  "items": [
    {"id": "ep-1", "url": "http://127.0.0.1:3001/unsafe", "method": "GET", "source": "crawler", "status_code": 200, "details": {}}
  ],
  "total": 5,
  "limit": 50,
  "offset": 0,
  "inputs": {
    "items": [
      {"id": "inp-1", "url": "http://127.0.0.1:3001/unsafe", "parameter": "q", "method": "GET", "source": "query", "skip_reason": null}
    ],
    "total": 4,
    "limit": 50,
    "offset": 0
  }
}
```

---

### `GET /api/scans/{id}/actions`
Incremental polling feed for the live agent timeline.

- **Auth Required:** Yes
- **Query Parameters:** `after_sequence` (int, default: 0), `limit` (int, default: 50)
- **Response (200 OK):**
```json
{
  "items": [
    {
      "id": "act-1",
      "sequence": 1,
      "tool_name": "nmap_scan",
      "arguments": {},
      "observation": "0 findings; 0 requests used",
      "rationale": "Inspecting open ports and host reachability on target.",
      "outcome": "error",
      "execution_mode": "gemini_live",
      "provider_latency_ms": 150,
      "started_at": "2026-10-19T16:28:05Z",
      "ended_at": "2026-10-19T16:28:06Z"
    }
  ],
  "total": 28,
  "limit": 50,
  "offset": 0,
  "latest_sequence": 28,
  "scan_status": "completed"
}
```

---

## 5. Findings

### `GET /api/scans/{id}/findings`
Lists security findings for a scan with optional filters.

- **Auth Required:** Yes
- **Query Parameters:**
  - `severity`: Filter by `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, or `INFO`.
  - `status`: Filter by `potential`, `confirmed`, `needs_review`, `informational`, `false_positive`.
  - `type`: Filter by technical source type (e.g. `HTML_INJECTION_INDICATOR`).
- **Response (200 OK):**
```json
{
  "items": [
    {
      "id": "fnd-1",
      "scan_id": "6f61fdef-2b3b-4077-8130-1bc361ec9a57",
      "type": "HTML_INJECTION_INDICATOR",
      "name": "Unescaped HTML reflection; review for XSS",
      "severity": "HIGH",
      "source_severity": "MEDIUM",
      "status": "confirmed",
      "verified_classification": "REFLECTED_XSS",
      "url": "http://127.0.0.1:3001/unsafe",
      "method": "GET",
      "parameter": "q",
      "description": "A harmless supplied HTML element was recognized in the response.",
      "recommendation": "Review reflection context and ensure input is HTML entity encoded.",
      "review_required": false,
      "evidence_ids": ["evi-1"],
      "created_at": "2026-10-19T16:28:10Z"
    }
  ],
  "total": 23,
  "limit": 50,
  "offset": 0
}
```

---

### `GET /api/findings/{id}`
Returns full finding details, linked evidence payloads, and verification history.

- **Auth Required:** Yes
- **Response (200 OK):** Contains the finding model plus `evidence` and `verification_history` arrays.

---

## 6. Dashboard

### `GET /api/dashboard`
Returns high-level security metrics across all owned scans.

- **Auth Required:** Yes
- **Response (200 OK):**
```json
{
  "scan_totals": {
    "queued": 0,
    "running": 0,
    "completed": 5,
    "partial": 1,
    "failed": 0,
    "cancelled": 0
  },
  "actionable_findings": {
    "CRITICAL": 0,
    "HIGH": 3,
    "MEDIUM": 8,
    "LOW": 14
  },
  "average_score": 78.5,
  "recent_scans": [ /* recent ScanView objects */ ]
}
```

---

## 7. Reports

### `POST /api/scans/{id}/reports`
Compiles a standalone HTML audit report for a terminal scan.

- **Auth Required:** Yes
- **Response (200 OK):**
```json
{
  "id": "rep-01a834b",
  "scan_id": "6f61fdef-2b3b-4077-8130-1bc361ec9a57",
  "generated_at": "2026-10-19T16:29:00Z",
  "state_version": 96,
  "format": "html",
  "artifact_id": "6f61fdef-2b3b-4077-8130-1bc361ec9a57_v96.html",
  "summary": {
    "score": 73.0,
    "overall_risk": "HIGH",
    "findings_count": 23
  }
}
```

---

### `GET /api/reports/{id}/download`
Downloads the compiled HTML audit report.

- **Auth Required:** Yes
- **Response (200 OK):** `text/html; charset=utf-8` with Content-Disposition attachment header and restrictive Content Security Policy.
