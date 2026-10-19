# Backend Architecture & FastAPI Structure

> **In this page:** Architectural analysis of the WebGuard AI FastAPI backend (`backend/`), detailing application lifespan, dependency injection, session authentication, error envelopes, and CORS configuration.  
> **Audience:** Backend engineers and security auditors.

---

## FastAPI Application Layout

The backend server is implemented in [`backend/main.py`](backend/main.py) and structured using standard FastAPI and Starlette design patterns:

```
backend/
├── main.py            # App factory (create_app), route handlers, and lifespan lifecycle
├── config.py          # Settings dataclass, environment variable parsing, Limits, URL canonicalization
├── db.py              # SQLAlchemy engine initialization, SessionLocal sessionmaker, declarative Base
├── models.py          # SQLAlchemy 2.0 mapped models (User, Target, Scan, Endpoint, Finding, etc.)
├── schemas.py         # Pydantic models, API request/response view contracts, status enums
├── auth.py            # Argon2 password verification, token hashing, session resolution, user provisioning
├── agent/             # Autonomous agent loop, provider adapters, tool registry
└── services/          # Background scan worker, report generator, scoring heuristic, finding verification
```

---

## Lifespan Management

FastAPI's modern lifespan context manager (`@asynccontextmanager`) manages background workers and shared resources across application startup and shutdown:

```python
# backend/main.py: lifespan context manager
@asynccontextmanager
async def lifespan(application: FastAPI):
    worker = ScanWorker(factory, settings, runner)
    application.state.worker = worker
    application.state.scan_creation_lock = threading.Lock()
    worker.start()
    try:
        yield
    finally:
        worker.stop()
```

### Key Responsibilities:
1. **Startup Recovery:** Upon launch, `worker.start()` executes `recover_interrupted(factory)`, safely marking any scans abandoned in a `running` state (e.g. from an ungraceful server termination) as `partial` or `failed` with explicit reason annotations. Active network probes are never automatically replayed.
2. **Scan Creation Concurrency Control:** `application.state.scan_creation_lock` ensures atomic check-and-insert operations when creating new scans, strictly enforcing that only one active scan (`queued` or `running`) can exist in the system at any time.
3. **Graceful Shutdown:** During process termination, `worker.stop()` sets internal thread events, allowing in-flight bounded operations to finish safely without corrupting the database.

---

## Dependency Injection Flow

WebGuard AI leverages FastAPI's `Depends` system for session validation and database lifecycle management:

```mermaid
flowchart TD
    Req[Incoming HTTP Request] --> AuthDep[user_session Dependency<br>Resolves Bearer Token from Authorization Header]
    Req --> DBDep[db_session Dependency<br>Yields SQLAlchemy Session from SessionLocal]
    AuthDep -->|Valid Token| User[Authenticated User Object]
    AuthDep -->|Missing / Expired| Err401[401 Unauthorized]
    User --> Ownership[owned Helper Function]
    DBDep --> Ownership
    Ownership -->|Resource owned by user| Handler[Route Handler Logic]
    Ownership -->|Resource owned by other| Err404[404 Not Found]
```

### 1. `db_session`
Yields a thread-local SQLAlchemy `Session` bound to the active request context, guaranteeing automatic closure and resource cleanup upon response dispatch.

### 2. `user_session`
Extracts the HTTP `Authorization` header, verifies the `Bearer <token>` format, computes the SHA-256 digest of the raw token, and queries `session_tokens` for an active, non-expired session. Returns the authenticated `User` model.

### 3. `owned(db, model, resource_id, user)`
Guarantees tenant isolation. Queries for the requested entity while asserting that its `owner_id` matches the authenticated `user.id`. If absent or owned by another user, it raises an HTTP `404 Not Found` (rather than a `403 Forbidden`) to avoid leaking resource existence.

---

## Standard Error Envelope

Every client-facing error returned by the backend conforms to a predictable JSON envelope:

```json
{
  "error": {
    "code": "invalid_credentials",
    "message": "Invalid username or password",
    "details": null
  }
}
```

### Custom Exception Handlers:
- **`StarletteHTTPException` Handler:** Wraps standard HTTP exceptions into the unified envelope format.
- **`RequestValidationError` Handler:** Intercepts Pydantic schema validation failures and formats validation errors into `details.validation_errors` without exposing internal stack traces.

---

## CORS & Ingress Security

Cross-Origin Resource Sharing (CORS) is configured via `CORSMiddleware` using explicit origins defined by the `FRONTEND_ORIGINS` setting:

- **Wildcard Prohibited:** The backend explicitly forbids `FRONTEND_ORIGINS=*`. Startup validation raises a `ValueError` if a wildcard is supplied.
- **Explicit Protocol & Host:** Allowed frontend origins must specify explicit HTTP or HTTPS schemes and loopback hostnames (e.g., `http://127.0.0.1:5173`).
- **Development Proxy Option:** When using the React Vite frontend, Vite proxies `/api` requests directly to `http://localhost:8000`, operating on the same origin and bypassing browser CORS checks entirely during development.
