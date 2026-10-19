# API Overview & Conventions

> **In this page:** General guidelines for consuming the WebGuard AI REST API, including base URLs, Bearer authentication, pagination, incremental polling, and standard error handling.  
> **Audience:** Frontend developers, API integrators, and security engineers.

---

## Base URL & Interactive Documentation

All REST API endpoints are namespaced under the `/api` prefix:

```http
http://127.0.0.1:8000/api
```

When running the backend server, interactive OpenAPI documentation is automatically available:
- **Swagger UI:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **ReDoc:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)
- **OpenAPI Schema (JSON):** [http://127.0.0.1:8000/openapi.json](http://127.0.0.1:8000/openapi.json)

> **Note:** The `/docs` URL served by the FastAPI application is an interactive Swagger interface. It is completely distinct from the `/docs/` documentation directory in the GitHub repository.

---

## Authentication & Headers

With the exception of `GET /api/health` and `POST /api/auth/login`, all endpoints require HTTP Bearer token authentication:

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

Tokens are acquired via `POST /api/auth/login` and expire after **12 hours**. Unauthenticated or expired requests receive an HTTP `401 Unauthorized` response.

---

## Pagination & List Conventions

All collection endpoints (targets, scans, endpoints, findings, reports) accept bounded pagination query parameters:

| Parameter | Type | Default | Constraints | Description |
|---|---|---|---|---|
| **`limit`** | `integer` | `50` | Min `1`, Max `100` | Maximum number of items to return in a single page. |
| **`offset`** | `integer` | `0` | Min `0` | Number of items to skip before returning results. |

### Paginated Response Structure:
```json
{
  "items": [ /* array of records */ ],
  "total": 42,
  "limit": 50,
  "offset": 0
}
```

---

## Incremental Polling Conventions

WebGuard AI uses **cursor-based incremental polling** for real-time scan monitoring:

- **Scan Details (`GET /api/scans/{id}`):** Poll every 1–2 seconds to observe top-level state changes (`status`, `stage`, `security_score`, `requests_used`).
- **Ordered Action Trace (`GET /api/scans/{id}/actions?after_sequence=N`):** Poll with the highest sequence number received so far. The response returns:
  ```json
  {
    "items": [ /* new actions with sequence > N */ ],
    "total": 28,
    "limit": 100,
    "offset": 0,
    "latest_sequence": 28,
    "scan_status": "completed"
  }
  ```
- **Stop Condition:** Cease polling once `scan_status` becomes terminal (`completed`, `partial`, `failed`, or `cancelled`).

---

## Standard Error Envelope

All API errors return a standard JSON envelope with appropriate HTTP status codes:

```json
{
  "error": {
    "code": "resource_not_found",
    "message": "The requested scan was not found",
    "details": null
  }
}
```

### Common HTTP Status Codes:
- `200 OK`: Request succeeded.
- `201 Created`: Resource successfully created (e.g., target added).
- `202 Accepted`: Scan successfully queued for background execution.
- `401 Unauthorized`: Missing, invalid, or expired Bearer token.
- `403 Forbidden`: User attempted to start a scan without confirming authorization (`authorized: true`).
- `404 Not Found`: Resource does not exist, or belongs to another user.
- `409 Conflict`: Scan lifecycle conflict (e.g., a scan is already running; only one active scan allowed).
- `422 Unprocessable Entity`: Request body failed schema validation (e.g. non-local URL).
