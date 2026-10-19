# System Architecture Overview

> **In this page:** High-level structural architecture of WebGuard AI, detailing system layers, component interactions, end-to-end data flow, and sequence diagrams from scan creation to final report delivery.  
> **Audience:** Architects, system integrators, and core contributors.

---

## Layered System Architecture

WebGuard AI is structured into five distinct, loosely coupled layers:

```mermaid
flowchart TD
    subgraph Layer1 [1. Presentation Layer]
        UI[React 18 Neo-Brutalist Web Console<br>Vite + Tailwind CSS + TanStack Query]
        CLI[Direct CLI Baseline<br>tools.run_assessment]
    end

    subgraph Layer2 [2. API & Ingress Layer]
        FastAPI[FastAPI REST API /api<br>Uvicorn Server]
        Auth[Argon2id Session Authenticator<br>Opaque Bearer Token Resolver]
        CORS[Explicit Origin Validator]
    end

    subgraph Layer3 [3. Service & Orchestration Layer]
        Worker[Lifespan Serial Worker<br>backend.services.jobs.ScanWorker]
        Agent[Agentic Reasoning Loop<br>backend.agent.loop.run_scan]
        Providers[Provider Adapters<br>OpenAI / Gemini / Local Heuristic]
        Scorer[Deterministic Scoring Engine<br>Policy v1]
        Reporter[Sanitized HTML Report Builder]
    end

    subgraph Layer4 [4. Security Tools Engine]
        Registry[ToolRegistry with Schema Gating]
        Scope[RequestPolicy & Pacing Engine]
        Tools[Bounded Pentesting Tools<br>Nmap / HTTP / TLS / Crawler / XSS / SQLi / Playwright]
    end

    subgraph Layer5 [5. Persistence & Storage Layer]
        SQLAlchemy[SQLAlchemy 2.0 ORM]
        Alembic[Alembic Migrations]
        DB[(SQLite / PostgreSQL)]
        Disk[Filesystem Report Storage]
    end

    UI -->|JSON REST over HTTP| FastAPI
    CLI --> Tools
    FastAPI --> Auth
    FastAPI --> CORS
    FastAPI --> Worker
    Worker --> Agent
    Agent <--> Providers
    Agent --> Registry
    Registry --> Scope
    Scope --> Tools
    Agent --> Scorer
    FastAPI --> Reporter
    Worker --> SQLAlchemy
    Agent --> SQLAlchemy
    Reporter --> Disk
    SQLAlchemy --> Alembic
    Alembic --> DB
```

---

## Component Responsibilities

| Component | Module | Responsibility |
|---|---|---|
| **API Server** | [`backend/main.py`](backend/main.py) | Exposes authenticated REST endpoints, enforces CORS, validates Pydantic request models, and supervises lifespan services. |
| **Authentication** | [`backend/auth.py`](backend/auth.py) | Provisions users via CLI, verifies passwords with Argon2id, generates opaque session tokens, and tracks login failures with lockouts. |
| **Serial Worker** | [`backend/services/jobs.py`](backend/services/jobs.py) | Runs as a lifespan-managed background thread, executing queued scans one at a time, handling cancellations, and recovering interrupted scans after restarts. |
| **Agent Reasoning Loop** | [`backend/agent/loop.py`](backend/agent/loop.py) | Executes the 5-phase assessment loop, computes eligible actions based on code preconditions, and compacts state for provider consumption. |
| **Provider Adapter** | [`backend/agent/provider.py`](backend/agent/provider.py) | Translates compact state and tool schemas into function-call decisions using OpenAI, Google Gemini, or the local autonomous heuristic planner. |
| **Tool Registry** | [`backend/agent/registry.py`](backend/agent/registry.py) | Bridges high-level agent decisions to underlying security modules, enforcing origin scopes, parameter validation, and evidence normalization. |
| **Security Tools** | [`tools/`](tools/) | Standalone synchronous pentesting tools performing port scanning, HTTP response analysis, route crawling, injection fuzzing, and Playwright browser verification. |
| **Scoring Service** | [`backend/services/scoring.py`](backend/services/scoring.py) | Computes deterministic Policy v1 risk points, security score (0–100), and overall risk from deduplicated findings. |
| **Reporting Service** | [`backend/services/reporting.py`](backend/services/reporting.py) | Compiles persisted scan findings, action traces, and methodology into standalone, strictly escaped HTML reports. |

---

## End-to-End Execution Sequence

The diagram below traces an assessment from initial user authorization to report generation:

```mermaid
sequenceDiagram
    autonumber
    actor User as Security Analyst
    participant UI as Web Frontend (Port 5173)
    participant API as FastAPI Backend (Port 8000)
    participant DB as Database (SQLite/Postgres)
    participant Worker as Scan Worker Thread
    participant Agent as Agent Loop
    participant LLM as Provider (Gemini/OpenAI/Local)
    participant Tools as Security Tools Engine
    participant Target as Local Target (:3001)

    User->>UI: Add Target & Click "Start Scan"
    UI->>API: POST /api/scans {target_id, authorized: true}
    API->>DB: Insert Scan (status='queued')
    API->>Worker: notify()
    API-->>UI: 202 Accepted {id, status: 'queued'}

    Worker->>DB: Fetch next queued scan -> update status='running'
    Worker->>Agent: run_scan(scan_id)

    loop While decisions < 60 and not finished
        Agent->>DB: Read endpoints, inputs, findings, tool history
        Agent->>Agent: Compute allowed actions (_options)
        Agent->>LLM: decide(state, options)
        LLM-->>Agent: Decision(tool_name, arguments, rationale)
        Agent->>DB: Record AgentAction (sequence N)
        Agent->>Tools: execute(tool_name, arguments)
        Tools->>Target: Outbound HTTP / Probe / Browser Check
        Target-->>Tools: Response
        Tools-->>Agent: Normalized Result + Evidence
        Agent->>DB: Persist Findings, Evidence, and ToolExecution
    end

    Agent->>DB: finish_assessment -> calculate Policy v1 score
    Agent-->>Worker: {status: 'completed'}
    Worker->>DB: Mark scan finished_at, score, status='completed'

    UI->>API: GET /api/scans/{id} (polling)
    API-->>UI: Status='completed', Score=73.0, Findings=23
    User->>UI: Click "Generate Audit Report"
    UI->>API: POST /api/scans/{id}/reports
    API->>DB: Read full trace, findings, and evidence
    API->>API: Compile Escaped HTML Report
    API-->>UI: Report metadata & Sandboxed iframe preview
```
