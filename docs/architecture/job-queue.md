# Background Job Queue & Serial Worker

> **In this page:** Deep architectural analysis of the background job worker (`backend/services/jobs.py`), scan lifecycle states, cancellation semantics, and crash recovery mechanics.  
> **Audience:** Backend engineers, DevOps teams, and core maintainers.

---

## Serial Worker Architecture

WebGuard AI executes security assessments through an application-lifespan background thread: **`ScanWorker`** ([`backend/services/jobs.py`](backend/services/jobs.py)).

```mermaid
stateDiagram-v2
    [*] --> queued: POST /api/scans
    
    queued --> running: Worker claims next job
    queued --> cancelled: POST /api/scans/{id}/cancel
    
    running --> completed: All planned tools succeed
    running --> partial: Limitations or budget hit
    running --> failed: Fatal exception or 0 evidence
    running --> cancelled: Cancel requested & acknowledged
    
    running --> partial: Crash Recovery (with evidence)
    running --> failed: Crash Recovery (without evidence)
    
    completed --> [*]
    partial --> [*]
    failed --> [*]
    cancelled --> [*]
```

---

## Why a Serial Worker in this Release?

A core design constraint of WebGuard AI is that **only one scan runs at a time**:

1. **Local System Resource Protection:** WebGuard AI targets local development servers and containers (`127.0.0.1`). Running concurrent multi-threaded assessments against a single local application would skew response latency, trigger artificial timeouts, and cause port contention.
2. **Deterministic Rate Pacing:** Serial execution guarantees that the global request pacing ($5\text{ req/sec}$) and request budgets ($300\text{ requests}$) are strictly respected without distributed lock overhead.
3. **Audit Reproducibility:** Single-worker execution produces clean, sequentially ordered action sequences without interleaved log traces.

---

## Scan Lifecycle States

A scan record transitions through the following statuses:

| Status | Terminal? | Meaning |
|---|---|---|
| **`queued`** | No | Scan created and waiting for worker availability. Can be cancelled immediately. |
| **`running`** | No | The worker has claimed the scan and the agent loop is actively executing actions. |
| **`completed`** | Yes | All supported planned coverage executed successfully to completion. |
| **`partial`** | Yes | The assessment terminated with useful evidence, but some checks failed, timed out, or hit limits (e.g. Nmap unavailable, deadline exceeded). |
| **`failed`** | Yes | The assessment halted without producing actionable security evidence (e.g., target host unreachable, unhandled worker exception). |
| **`cancelled`** | Yes | Cancellation was requested by the user and confirmed between bounded operations. |

---

## Cancellation Semantics

Cancellation is requested via `POST /api/scans/{id}/cancel` and handled gracefully:

1. **Non-Destructive Flagging:** The API sets `cancel_requested = True` in the database.
2. **Cooperative Inter-Step Checks:** The agent loop checks `should_cancel()` between tool invocations and before every network request.
3. **No Unsafe Thread Termination:** WebGuard AI does **not** forcefully kill running Python threads with asynchronous exceptions. If a tool request is currently in-flight, it is allowed to complete within its bounded timeout before the worker cleanly terminates the scan.

---

## Crash Recovery (`recover_interrupted`)

If the backend server process is abruptly stopped, killed, or restarted while a scan is in progress:

1. On the subsequent application startup, `ScanWorker.start()` invokes `recover_interrupted(self.factory)`.
2. It queries for any scans remaining in the `running` state:
   ```python
   # backend/services/jobs.py: recover_interrupted()
   abandoned = list(db.scalars(select(Scan).where(Scan.status == "running")))
   for scan in abandoned:
       evidence_count = db.scalar(select(func.count(Evidence.id)).where(Evidence.scan_id == scan.id)) or 0
       scan.status = "partial" if evidence_count else "failed"
       scan.stage = "interrupted"
       scan.finish_reason = "Worker interrupted during an active scan; active probe was not replayed"
       scan.provisional = True
       scan.finished_at = now()
   ```
3. **Never Replay Active Probes:** To avoid re-sending potentially disruptive payloads to an application after a crash, active running probes are never replayed. Mid-execution actions with `outcome = null` are closed with `outcome = "interrupted"`.
