# Database Architecture & Entity Relationships

> **In this page:** Complete database schema reference for WebGuard AI, detailing tables, foreign keys, constraints, indexes, Alembic migrations, and the hybrid normalized/JSON storage architecture.  
> **Audience:** Database administrators, backend engineers, and data analysts.

---

## Storage Architecture

WebGuard AI uses **SQLAlchemy 2.0** as its Object Relational Mapper and **Alembic** for schema migrations.

- **Primary Default (SQLite):** Configured out-of-the-box as `sqlite:///webguard.db`. Ideal for zero-dependency local development.
- **Production Option (PostgreSQL):** Fully compatible with PostgreSQL via the `psycopg` driver by setting `DATABASE_URL=postgresql://user:pass@host:5432/dbname`.
- **Hybrid Storage Design:** Frequently queried attributes (such as URLs, severities, statuses, sequences, and timestamps) are normalized into indexed columns. Variable-shape payloads (such as raw tool results, HTTP evidence, provider usage metrics, and limits snapshots) are stored in structured `JSON` columns.

---

## Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o{ session_tokens : "has"
    users ||--o{ targets : "owns"
    users ||--o{ scans : "launches"
    targets ||--o{ scans : "targeted by"
    scans ||--o{ endpoints : "discovers"
    scans ||--o{ observed_inputs : "records"
    scans ||--o{ tool_executions : "runs"
    scans ||--o{ findings : "contains"
    scans ||--o{ evidence : "collects"
    scans ||--o{ verifications : "verifies"
    scans ||--o{ agent_actions : "traces"
    scans ||--o{ reports : "generates"
    findings ||--o{ verifications : "tested by"
    findings ||--o{ evidence : "supported by"
    agent_actions ||--o{ tool_executions : "invokes"
    endpoints ||--o{ observed_inputs : "exposes"

    users {
        string id PK
        string username UK
        string password_hash
        datetime created_at
    }

    session_tokens {
        string id PK
        string user_id FK
        string token_hash UK
        datetime expires_at
        datetime created_at
    }

    login_attempts {
        string username PK
        integer failures
        datetime locked_until
        datetime updated_at
    }

    targets {
        string id PK
        string owner_id FK
        text submitted_url
        text canonical_url
        json allowed_origins
        string tls_profile
        datetime created_at
    }

    scans {
        string id PK
        string owner_id FK
        string target_id FK
        string status
        string stage
        float score
        string overall_risk
        boolean provisional
        json scope
        json limits
        json coverage
        json state
        integer state_version
        datetime authorized_at
        datetime started_at
        datetime finished_at
        text finish_reason
        boolean cancel_requested
        datetime created_at
    }

    endpoints {
        string id PK
        string scan_id FK
        text url
        string method
        string source
        integer status_code
        json details
    }

    observed_inputs {
        string id PK
        string scan_id FK
        string endpoint_id FK
        text url
        string parameter
        string method
        string source
        text skip_reason
        json details
    }

    tool_executions {
        string id PK
        string scan_id FK
        string action_id FK
        string name
        string status
        string original_status
        integer duration_ms
        json arguments
        json raw_result
        text error
        json evidence_ids
        datetime started_at
        datetime ended_at
    }

    findings {
        string id PK
        string scan_id FK
        string fingerprint UK
        string source_type
        string name
        string source_severity
        string effective_severity
        string status
        string verified_classification
        float confidence
        text url
        string method
        string parameter
        text description
        text recommendation
        boolean review_required
        json evidence_ids
        datetime created_at
    }

    evidence {
        string id PK
        string scan_id FK
        string finding_id FK
        string tool_execution_id FK
        string source_tool
        json content
        json redactions
        datetime created_at
    }

    verifications {
        string id PK
        string scan_id FK
        string finding_id FK
        integer attempt
        string tool_status
        string outcome
        string previous_status
        string applied_status
        text decision_reason
        json evidence_ids
        datetime created_at
    }

    agent_actions {
        string id PK
        string scan_id FK
        integer sequence UK
        text observation
        text rationale
        string tool_name
        json arguments
        string outcome
        text next_summary
        string execution_mode
        json provider_usage
        integer provider_latency_ms
        datetime started_at
        datetime ended_at
    }

    reports {
        string id PK
        string scan_id FK
        integer state_version
        string format
        string artifact_id
        json summary
        datetime generated_at
    }
```

---

## Schema Migration Management

Database migrations are tracked via Alembic ([`migrations/`](migrations/)):

- **Initial Revision (`migrations/versions/0001_initial.py`):** Provisions all 13 core tables, indexes, and unique constraints.
- **Applying Migrations:**
  ```bash
  python -m alembic upgrade head
  ```
- **Automatic Downgrade Support:** Rollbacks are supported via `python -m alembic downgrade base`.
