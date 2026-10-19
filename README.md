# WebGuard AI

**Autonomous, grounded web application security assessment with active browser exploit verification and deterministic scoring.**

[![License: GPL-3.0](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Python: 3.11+](https://img.shields.io/badge/Python-3.11%20%7C%203.12%20%7C%203.13-blue.svg)](https://www.python.org/)
[![Node.js: 18+](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61DAFB.svg)](https://react.dev/)

---

> ⚠️ **ETHICAL USE WARNING**: WebGuard AI is designed and distributed exclusively for authorized local security assessments (`127.0.0.1` / `localhost`). Scanning targets without prior explicit written permission is illegal. The system strictly rejects non-loopback addresses at the network boundary.

---

## What is WebGuard AI?

WebGuard AI is an autonomous Dynamic Application Security Testing (DAST) platform for modern web applications. Unlike traditional scanners that run blind, brute-force dictionary attacks across every URL, WebGuard AI deploys an **Observe → Plan → Act → Analyze → Decide** agentic loop. 

The AI agent reasoner selects actions based on live target observations, but operates under strict architectural grounding: **the LLM supplies trusted database record IDs, never arbitrary URLs or raw injection payloads**. Detected HTML injection vulnerabilities are actively verified inside a real headless Chromium browser by intercepting JavaScript dialog execution (`alert()`, `confirm()`), completely eliminating false positives. Overall posture is calculated using **Policy v1**, an open and deterministic mathematical scoring formula.

---

## Architecture Flow

```mermaid
flowchart TD
    subgraph UI ["User Interface (React 18 + Vite)"]
        Dashboard["Operator Dashboard"]
        LiveFeed["Live Decision Stream"]
        ScoreReport["Score & Sandboxed Report"]
    end

    subgraph API ["FastAPI Control Plane"]
        AuthMiddleware["Argon2id Auth & Session Tokens"]
        ScanWorker["Serial Job Worker (Single-Scan Queue)"]
        ScopeCheck{"Loopback Scope Check<br/>127.0.0.1 / localhost"}
    end

    subgraph Agent ["Autonomous Agent Orchestration"]
        Observer["Target Observer & State Compactor"]
        LLMProvider["LLM Reasoner<br/>(Gemini / OpenAI / Heuristic)"]
        GroundedFilter["Option Pre-Filter<br/>(Trusted DB Record IDs)"]
    end

    subgraph Execution ["Security Tools & Verification"]
        Tools["10 Security Tools<br/>(Nmap, Crawl, Headers, Fuzzing)"]
        PlaywrightBrowser["Headless Chromium<br/>(DOM Event Dialog Trapping)"]
        PolicyScorer["Deterministic Policy v1 Scorer<br/>0 - 100 Mathematical Baseline"]
    end

    subgraph TargetEnv ["Local Target Environment"]
        TargetApp["Authorized Target Service<br/>(e.g., demo.xss_lab :3001)"]
    end

    Dashboard -->|POST /api/scans| AuthMiddleware
    AuthMiddleware --> ScopeCheck
    ScopeCheck -->|Authorized| ScanWorker
    ScanWorker --> Observer
    Observer --> GroundedFilter
    GroundedFilter --> LLMProvider
    LLMProvider -->|Structured Tool Call| Tools
    Tools <-->|Bounded GET Traffic| TargetApp
    Tools -->|HTML Injection Signal| PlaywrightBrowser
    PlaywrightBrowser <-->|Active DOM Execution| TargetApp
    PlaywrightBrowser -->|Verified Finding| PolicyScorer
    PolicyScorer -->|Persist Results| LiveFeed
    PolicyScorer -->|Generate HTML Report| ScoreReport
```

---

## Key Features

- 🧠 **Autonomous Decision Making**: An intelligent Observe-Plan-Act agent loop that prioritizes security checks tactically instead of running exhaustive brute-force attacks.
- 🔒 **Grounded Model Safety**: The LLM chooses from pre-validated, database-persisted record IDs. It cannot hallucinate URLs, payloads, or findings.
- 🧪 **Zero-False-Positive XSS Verification**: Suspected reflected XSS vulnerabilities are executed inside headless Playwright Chromium. If JavaScript dialogs (`alert()`) trigger, the finding is marked `verified`.
- 📊 **Deterministic Policy v1 Scoring**: Generates an auditable, mathematical 0–100 security score derived from verified deduplicated finding fingerprints—no subjective LLM score generation.
- 🛡️ **Hard-Coded Loopback Boundary**: Hard-coded network isolation strictly limits scans to `127.0.0.1` and `localhost`. External subnets and remote IP addresses are rejected at the API root.
- ⚡ **Strict Budgeting & Pacing**: Configurable request limits (default: 60), request pacing (10 req/s), and timeouts (300s) protect local servers from denial-of-service.
- 📄 **Sandboxed Audit Reports**: Self-contained, interactive HTML reports protected by a strict Content-Security-Policy (`default-src 'none'; style-src 'unsafe-inline'; sandbox`).
- 🎨 **Neo-Brutalist Dashboard**: Modern, high-contrast React 18 user interface featuring live reasoning step inspection, collapsible findings drawers, and audit report previews.

---

## How It Works in 5 Steps

1. **Observe**: The agent surveys the target footprint using Nmap port discovery, HTTP response header checks, and cookie attribute audits.
2. **Plan**: Discovered links and forms are parsed into canonical endpoints and query parameters, which are registered as trusted records in the database.
3. **Act**: The model selects an eligible, unattempted security tool (e.g. testing an observed GET input for reflected HTML injection). The tool runs wrapped in a rate-limited request policy.
4. **Verify**: If an injection indicator is returned, the engine launches headless Chromium to navigate to the payload URL. If an `alert()` dialog is trapped, the status upgrades from `potential` to `verified`.
5. **Score & Report**: The Policy v1 engine recalculates the target's security score ($0 - 100$), aggregates findings into SHA-256 fingerprints, and renders a sandboxed HTML audit report.

---

## Visual Walkthrough

> *Screenshots below illustrate the WebGuard AI dashboard during an active assessment:*

| Live Decision Streaming | Findings & Verification Drawer |
| :---: | :---: |
| *[Screenshot Placeholder: Real-time Observe-Plan-Act reasoning feed with tool execution pills and rationale]* | *[Screenshot Placeholder: Deduplicated findings breakdown categorized by severity and verification state]* |

| Policy v1 Security Scorecard | Sandboxed HTML Audit Report |
| :---: | :---: |
| *[Screenshot Placeholder: High-contrast 0-100 metric dial with mathematical deduction breakdown]* | *[Screenshot Placeholder: Sandboxed iframe report preview with proof-of-concept payloads and remediation]* |

---

## Quickstart

Run a full security assessment against the included vulnerable demo lab in 5 minutes:

### 1. Clone & Set Up Backend

```bash
# Clone the repository
git clone https://github.com/anchit-goel/webguard-AI.git
cd WebGuardAI

# Set up Python virtual environment
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
playwright install chromium
```

### 2. Configure Credentials & Initialize Database

```bash
# Copy environment configuration
cp .env.example .env

# Configure your provider in .env (gemini, openai, or local)
# Example for Google Gemini:
# LLM_PROVIDER=gemini
# LLM_MODEL=gemini-2.5-flash
# LLM_API_KEY=your_key_here

# Initialize database schema and admin account
alembic upgrade head
python -m backend.auth create-user admin admin@example.com "SuperSecret1234!"
```

### 3. Install Frontend & Run Full Stack

```bash
# Install frontend packages
cd frontend && npm install && cd ..

# Launch backend, frontend, and demo labs simultaneously
./start_demo.sh
```

Open **`http://localhost:5173`** in your browser, log in (`admin` / `SuperSecret1234!`), click **New Scan**, and enter `http://127.0.0.1:3001`!

For detailed instructions, see the [Quickstart Guide](docs/getting-started/quickstart.md).

---

## Technology Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Backend API** | FastAPI, Uvicorn, Python 3.11+ | REST control plane, session management, and serial job queue. |
| **Database** | SQLite (default), PostgreSQL compatible, SQLAlchemy 2.0, Alembic | Relational data persistence for scans, findings, and evidence. |
| **AI Reasoning** | Google GenAI SDK, OpenAI API, Native Heuristic Provider | Autonomous tactical planning and function-call selection. |
| **Browser Sandbox** | Playwright Chromium (headless) | Zero-false-positive DOM JavaScript execution and dialog trapping. |
| **Security Tools** | Nmap, Python `socket`, `urllib`, `re` | Loopback port scanning, HTTP analysis, TLS auditing, and fuzzing. |
| **Frontend UI** | React 18, Vite 6, TypeScript, Tailwind CSS | High-contrast Neo-Brutalist dashboard and live action feed. |
| **Authentication** | Argon2id (`argon2-cffi`), Opaque Bearer Tokens | Cryptographic password hashing and session authorization. |

---

## Repository Structure

```text
WebGuardAI/
├── backend/                  # FastAPI application & agent core
│   ├── main.py               # Application entrypoint & lifespan management
│   ├── config.py             # Settings, origins, and configuration schema
│   ├── models.py             # SQLAlchemy database models (13 tables)
│   ├── schemas.py            # Pydantic v2 API schemas
│   ├── auth.py               # Argon2id hashing & CLI user management
│   ├── agent/                # Autonomous reasoning subsystem
│   │   ├── loop.py           # Observe-Plan-Act execution loop
│   │   ├── provider.py       # LLM provider abstraction (Gemini/OpenAI/Local)
│   │   ├── registry.py       # Grounded tool dispatch & argument validation
│   │   ├── scope.py          # Loopback-only enforcement
│   │   └── limits.py         # Request, pacing, and deadline guardrails
│   ├── routers/              # API endpoints (/auth, /scans, /users)
│   └── services/             # Background scan worker, scoring, & reporting
├── tools/                    # Security inspection & fuzzing tools (10 tools)
│   ├── http_analyzer.py      # HTTP headers & cookie inspection
│   ├── xss_detector.py       # Reflected HTML injection parameter fuzzing
│   ├── sqli_detector.py      # SQL syntax error indicator detection
│   ├── finding_verifier.py   # Headless Playwright XSS verification
│   ├── endpoint_discovery.py # HTML link and route crawling
│   ├── tls_analyzer.py       # TLS handshake & certificate inspection
│   └── nmap_scanner.py       # Local port discovery
├── frontend/                 # React 18 + Vite dashboard
│   ├── src/
│   │   ├── components/       # Neo-Brutalist UI & feature components
│   │   ├── pages/            # Dashboard, ScanDetail, Login views
│   │   ├── hooks/            # useScanActions cursor polling hook
│   │   └── api/              # Strongly typed API client
├── demo/                     # Loopback vulnerable test fixtures
│   ├── xss_lab.py            # Vulnerable reflection & SQL lab (port 3001)
│   └── https_lab.py          # Local HTTPS test service (port 3443)
├── docs/                     # Full project documentation suite
├── tests/                    # Automated backend test suite (67 tests)
├── alembic/                  # Database migration versions
├── Dockerfile                # Production container definition
├── compose.demo.yml          # Docker Compose demo configuration
├── start_demo.sh             # Interactive local startup script
└── requirements.txt          # Python dependencies
```

---

## Documentation Navigation

Comprehensive documentation is available in the [`/docs`](docs/README.md) directory:

- **Getting Started**: [Quickstart](docs/getting-started/quickstart.md) | [Installation](docs/getting-started/installation.md) | [Configuration](docs/getting-started/configuration.md) | [Troubleshooting](docs/getting-started/troubleshooting.md)
- **Core Concepts**: [Overview](docs/concepts/overview.md) | [Agent Loop](docs/concepts/agent-loop.md) | [Verification](docs/concepts/findings-and-verification.md) | [Scoring](docs/concepts/scoring.md) | [Safety & Scope](docs/concepts/safety-and-scope.md)
- **Architecture**: [System Overview](docs/architecture/system-overview.md) | [FastAPI Backend](docs/architecture/backend.md) | [Agent Orchestration](docs/architecture/agent-orchestration.md) | [Security Tools](docs/architecture/security-tools.md) | [Job Queue](docs/architecture/job-queue.md) | [Database](docs/architecture/database.md) | [Frontend](docs/architecture/frontend.md) | [Security Model](docs/architecture/security-model.md)
- **Architecture Decisions**: [12 Formal ADRs](docs/architecture/decisions/README.md)
- **API Reference**: [API Overview](docs/api/overview.md) | [Endpoint Reference](docs/api/reference.md)
- **Guides**: [Running a Scan](docs/guides/running-a-scan.md) | [Demo Labs](docs/guides/demo-labs.md) | [Reports](docs/guides/reports.md) | [Adding a Tool](docs/guides/adding-a-tool.md) | [Adding a Provider](docs/guides/adding-an-llm-provider.md) | [Testing](docs/guides/testing.md) | [Deployment](docs/guides/deployment.md)
- **Project Governance**: [Roadmap](docs/project/roadmap.md) | [Known Limitations](docs/project/limitations.md) | [FAQ](docs/project/faq.md) | [Documentation Audit](docs/CHANGELOG-DOCS.md)

---

## Project Status & Roadmap

WebGuard AI is currently in active development (**v0.1.0**).
- **Completed**: Autonomous Observe-Plan-Act agent loop, grounded tool registry, Playwright DOM XSS verification, Policy v1 deterministic scoring, loopback enforcement, and React dashboard.
- **In Progress**: CI/CD GitHub Actions integration, enhanced DOM event trapping, and expanded fuzzing dictionaries.
- **Deliberately Deferred**: Automated POST state-changing fuzzing, multi-agent uncoordinated swarms, and PDF report generation. See [Roadmap](docs/project/roadmap.md) and [Known Limitations](docs/project/limitations.md) for rationale.

---

## Contributing

We welcome community contributions! Please review our [Contributing Guide](CONTRIBUTING.md) for development setup, branch/commit conventions, and PR checklists. All participants are expected to adhere to our [Code of Conduct](CODE_OF_CONDUCT.md).

---

## Security Policy

For security advisories or to report vulnerabilities in WebGuard AI, please review our [Security Policy](SECURITY.md). Never submit vulnerability reports to public issue trackers.

---

## License

WebGuard AI is open-source software licensed under the **GNU General Public License v3.0**. See the [LICENSE](LICENSE) file for terms and conditions.

---

## Acknowledgements

WebGuard AI builds upon modern open-source foundations:
- [FastAPI](https://fastapi.tiangolo.com/) and [Starlette](https://www.starlette.io/)
- [Playwright](https://playwright.dev/) for headless browser automation
- [SQLAlchemy](https://www.sqlalchemy.org/) and [Alembic](https://alembic.sqlalchemy.org/)
- [Google GenAI](https://ai.google.dev/) and [OpenAI](https://openai.com/)
- [React](https://react.dev/), [Vite](https://vitejs.dev/), and [Tailwind CSS](https://tailwindcss.com/)
- [Lucide Icons](https://lucide.dev/)
