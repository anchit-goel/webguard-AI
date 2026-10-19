# ADR-0002: Lifespan-Managed Serial Background Worker

## Status
Accepted

## Context
Security scans run for minutes and execute long-running synchronous network probes, headless browser automation, and LLM calls. These operations cannot run inside asynchronous FastAPI request/response handlers without blocking the event loop. Furthermore, assessments target local test applications on loopback, where concurrent assessments would overwhelm local ports and distort latency measurements.

## Decision
Implement a single **serial background worker** (`ScanWorker` in [`backend/services/jobs.py`](backend/services/jobs.py)) managed directly by FastAPI's lifespan context. Scans are persisted as `queued` in the database, claimed sequentially by the worker thread, and executed one at a time. The API enforces that only one active scan can exist simultaneously via an in-memory lock.

## Alternatives Considered
1. **Distributed Queue (Celery / Redis / RabbitMQ):** Rejected because it introduces external service dependencies (Redis/Erlang) that complicate local setup and academic deployment.
2. **FastAPI `BackgroundTasks`:** Rejected because `BackgroundTasks` are non-durable (jobs are lost on server restart), offer no crash recovery, and lack cancellation controls.
3. **Multi-Worker Parallelism:** Rejected because parallel scans against `127.0.0.1` would cause port contention, skew pacing, and risk denial-of-service against the local target.

## Consequences & Trade-offs
### Positive:
- **Zero External Infrastructure:** Runs entirely in-process using standard Python threads.
- **Durable Queue:** Queued scans survive server restarts and re-execute safely.
- **Predictable Local Load:** Guarantees only one security assessment probes the host at any given moment.

### Negative:
- **No Horizontal Scalability:** Cannot distribute multiple scans across a cluster of worker machines without refactoring to a distributed queue.
