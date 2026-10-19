# WebGuard AI — Frontend

Neo-brutalist security operations console for **WebGuard AI**, the agentic web-application security assessment platform. Built for Person 3 of the WebGuard AI engineering team.

---

## ⚡ Tech Stack & Architecture

- **Core:** React 18, Vite 6, TypeScript 5.6
- **Routing & State:** React Router v6, TanStack Query v5, Zustand (persisted via `sessionStorage` for tokens)
- **Styling:** Vanilla Tailwind CSS with custom **Neo-Brutalist + Security Cyberpunk** theme:
  - 3–4px solid black borders (`border-4 border-black dark:border-black`)
  - Zero-blur hard drop shadows (`shadow-[6px_6px_0px_#000]`)
  - Sharp corners (`rounded-none` / `rounded-sm`)
  - Space Grotesk display typography and Space Mono code blocks
  - Vivid palette: Electric Yellow (`#FACC15`), Agent Purple (`#7C3AED`), Danger Red (`#EF4444`), Terminal Green (`#22C55E`)
  - Complete Dark/Light Mode toggle with persistent preference
- **Data Visualization:** Recharts (responsive bar and pie charts styled with brutalist borders and high-contrast palettes)
- **Icons:** Lucide React
- **Testing & Quality:** Vitest + React Testing Library + JSDOM, ESLint 9 (flat config) with custom rule prohibiting `dangerouslySetInnerHTML`

---

## 🛡️ Critical Security Constraints

1. **Zero Raw HTML Injection:** Captured scan outputs, reflection proofs, and payload excerpts can contain hostile XSS strings. The frontend **never** uses `dangerouslySetInnerHTML`. All untrusted strings are tokenized into safe text nodes with syntax highlighting in `<CodeBlock>`.
2. **Report Sandboxing:** HTML audit reports are rendered inside `<iframe sandbox="" srcDoc={...}>`. An empty `sandbox=""` disables script execution, form submissions, popups, and same-origin privileges.
3. **Local Target Validation:** Targets are validated client-side against the same whitelist as `backend/config.py` (strictly `127.0.0.1` or `localhost`), rejecting remote IPs, public domains, and embedded credentials before reaching the server.
4. **Authenticated Asset Downloads:** Reports require HTTP Bearer authorization headers; file downloads are performed via authorized `fetch` blob streaming rather than insecure raw links.

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd frontend
npm install
```

### 2. Run in Mock Mode (No Backend Required)
You can test the entire application, full UI flows, and simulated live scans out-of-the-box without starting FastAPI or LLM providers:
```bash
# Start with Mock Service Worker enabled:
npm run dev:mock
```
Then open [http://127.0.0.1:5173](http://127.0.0.1:5173). You can sign in with any credentials (e.g. `admin` / `admin`).

### 3. Run with the Real FastAPI Backend
When running against the local FastAPI backend (`backend/main.py`):
```bash
# In the repository root, start backend:
source .venv/bin/activate
uvicorn backend.main:app --reload --port 8000

# In /frontend, start Vite dev server:
npm run dev
```
Vite will proxy all `/api/*` calls directly to `http://localhost:8000` (configurable via `VITE_PROXY_TARGET`).

---

## 🧪 Testing and Quality Assurance

| Command | Description |
|---|---|
| `npm test` | Runs the Vitest test suite (scoring calculations, target URL validators, cursor resumption, badges, findings filter) |
| `npm run typecheck` | Strict TypeScript compilation check (`tsc -b --noEmit`) |
| `npm run lint` | ESLint verification including AST checks forbidding raw HTML injection |
| `npm run build` | Full production build with Rollup chunk splitting (`vendor-react`, `vendor-charts`, `vendor-icons`, `vendor-query`) |
| `npm run preview` | Previews the production bundle locally |

---

## 📂 Project Structure

```
frontend/
├── public/                  # Static assets & MSW service worker
├── src/
│   ├── api/                 # Strongly typed fetch client & endpoints matching backend/main.py
│   │   ├── client.ts        # ApiError, Bearer auth interceptor, 401 redirection
│   │   └── endpoints.ts     # Scans, Targets, Findings, Actions, Reports, Dashboard
│   ├── components/
│   │   ├── ui/              # Neo-brutalist primitives (Button, Card, Badge, Modal, Drawer, CodeBlock...)
│   │   └── features/        # High-order domain components:
│   │       ├── AgentTimeline.tsx    # Live agent reasoning trace (Observe → Plan → Act → Analyze → Decide)
│   │       ├── FindingsTable.tsx    # Filterable & searchable security findings list
│   │       ├── FindingDrawer.tsx    # Deep finding inspection with headless XSS browser execution proof
│   │       ├── ScoreGauge.tsx       # 0–100 Security score meter & risk tone badge
│   │       ├── OverviewPanel.tsx    # Policy v1 score breakdown & budget usage meters
│   │       ├── EndpointsPanel.tsx   # Crawled and discovered application routes & skip reasons
│   │       ├── ReportPanel.tsx      # Sandboxed HTML report viewer & auth-blob downloader
│   │       ├── AddTargetModal.tsx   # Target creation with local URL validation
│   │       └── StartScan.tsx        # Mandatory authorization checkbox confirmation modal
│   ├── hooks/               # TanStack query hooks & cursor-based incremental action polling
│   ├── lib/                 # Pure scoring, target URL validation, phase derivation, and findings logic
│   ├── mocks/               # MSW mock server simulating real dynamic scan execution
│   ├── pages/               # Routed pages (Dashboard, Scans, ScanDetail, Targets, Reports, StyleGuide)
│   ├── store/               # Zustand stores (Auth with sessionStorage, Toast, Theme)
│   ├── test/                # Unit test suites
│   ├── types/               # Exact TypeScript interface mirrors of backend schemas
│   ├── App.tsx              # Router provider & shell configuration
│   └── main.tsx             # React DOM entry point
├── Dockerfile               # Production multi-stage Docker build
├── nginx.conf               # Nginx server configuration with security headers & /api proxying
└── package.json
```

---

## 📋 API & Model Mapping Reference

- `backend/schemas.py::TargetOut` ➔ `Target` (`src/types/api.ts`)
- `backend/schemas.py::ScanOut` ➔ `Scan` (`src/types/api.ts`)
- `backend/schemas.py::AgentActionOut` ➔ `AgentAction` (`src/types/api.ts`)
- `backend/schemas.py::FindingOut` & `FindingDetailOut` ➔ `Finding` & `FindingDetail` (`src/types/api.ts`)
- `backend/schemas.py::ReportOut` ➔ `Report` (`src/types/api.ts`)
- `backend/services/scoring.py::PolicyV1` ➔ `POLICY_V1` & `scoreBreakdown()` (`src/lib/scoring.ts`)
