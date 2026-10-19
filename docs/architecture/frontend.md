# Frontend Architecture & Design System

> **In this page:** In-depth documentation of the WebGuard AI user interface (`frontend/`), detailing the React 18 + Vite tech stack, the Neo-Brutalist design system, state management, incremental action polling, and mock capabilities.  
> **Audience:** Frontend engineers, UI/UX designers, and contributors.

---

## Architecture & Technology Stack

The frontend is a modern Single Page Application (SPA) located in [`frontend/`](frontend/):

- **Core Framework:** React 18 with TypeScript 5.6 and Vite 6.
- **Routing:** React Router v6 with authenticated route guards (`ProtectedRoute.tsx`).
- **Server State & Caching:** TanStack Query v5 (React Query) for declarative caching, background refetching, and window-focus synchronization.
- **Client State:** Zustand:
  - `auth`: Stores active user profile and access token in `sessionStorage` (preventing token persistence in permanent local storage).
  - `theme`: Manages dark/light theme switching with `localStorage` persistence.
  - `toast`: Provides an imperative notification queue (`toast.success()`, `toast.error()`).
- **Visualizations:** Recharts for responsive severity breakdowns and posture history.
- **Icons:** Lucide React.
- **Mock Service Worker:** MSW (`public/mockServiceWorker.js`) simulating a live backend and progressive scan execution.

---

## The Neo-Brutalist Design System

The console features a custom **Neo-Brutalist + Security Cyberpunk** visual language designed for maximum legibility, high contrast, and tactile feedback:

```mermaid
flowchart LR
    Tokens[Design Tokens] --> Borders[3-4px Solid Black Borders]
    Tokens --> Shadows[Hard Drop Shadows: 6px 6px 0 #000]
    Tokens --> Colors[Cyberpunk Palette: Yellow, Purple, Green, Red]
    Tokens --> Typography[Space Grotesk + Space Mono]
    Tokens --> Corners[Sharp Corners: rounded-none]
```

### Visual Specifications:
- **Borders:** Heavy, solid borders (`border-4 border-black dark:border-black`).
- **Drop Shadows:** Zero-blur, hard offset geometric drop shadows (`shadow-[6px_6px_0px_#000]`), shifting to active press states (`active:translate-x-1 active:translate-y-1 active:shadow-none`).
- **Color Palette:**
  - **Electric Yellow (`#FACC15` / `bg-brand-yellow`):** Primary branding, warning accents, and call-to-action highlights.
  - **Agent Purple (`#7C3AED` / `bg-brand-purple`):** AI reasoning indicators, agent actions, and primary badges.
  - **Terminal Green (`#22C55E` / `bg-brand-green`):** Low risk, successful executions, and confirmed benign controls.
  - **Danger Red (`#EF4444` / `bg-brand-red`):** Critical and high-severity vulnerability alerts.
- **Typography:**
  - Headings & Display: **Space Grotesk** (`font-display`).
  - Code, Canaries & Evidence: **Space Mono** (`font-mono`).

---

## Incremental Polling Hook (`useScanActions`)

Real-time streaming over standard HTTP is implemented using **incremental cursor polling** in [`frontend/src/hooks/useScanActions.ts`](frontend/src/hooks/useScanActions.ts):

```mermaid
sequenceDiagram
    participant UI as Browser Hook (useScanActions)
    participant API as FastAPI Backend (/api/scans/{id}/actions)

    UI->>API: GET /actions?after_sequence=0
    API-->>UI: Actions 1..5 (latest_sequence=5, status='running')
    Note over UI: UI updates timeline with actions 1..5
    
    UI->>API: GET /actions?after_sequence=5
    API-->>UI: Actions 6..8 (latest_sequence=8, status='running')
    
    Note over UI,API: Action 8 has outcome=null (mid-execution)
    Note over UI: nextCursor rewinds to 7 to poll updated outcome
    
    UI->>API: GET /actions?after_sequence=7
    API-->>UI: Action 8 updated (outcome='success'), Action 9
    
    UI->>API: GET /actions?after_sequence=9
    API-->>UI: Action 10 (finish_assessment, status='completed')
    Note over UI: Stop polling (terminal status reached)
```

### Next Cursor Rewind Logic:
Normally, polling queries `after_sequence = highest_sequence`. However, if an action was captured mid-execution, its `outcome` is `null`. The backend will later populate its outcome upon completion. To prevent freezing mid-execution actions as perpetually "running", `nextCursor()` automatically rewinds to re-fetch the earliest pending action.

---

## Key Feature Components

| Component | File | Responsibility |
|---|---|---|
| **`AgentTimeline`** | [`AgentTimeline.tsx`](frontend/src/components/features/AgentTimeline.tsx) | Renders the live chronological feed of the 5-phase loop with sequence counters, execution latency badges, phase tags, and raw JSON argument inspectors. |
| **`FindingsTable`** | [`FindingsTable.tsx`](frontend/src/components/features/FindingsTable.tsx) | Tabular view of findings with real-time text search and multi-filtering across Severity (`CRITICAL`–`INFO`), Status (`confirmed`–`informational`), and Type. |
| **`FindingDrawer`** | [`FindingDrawer.tsx`](frontend/src/components/features/FindingDrawer.tsx) | Accessible slide-over drawer showing technical vulnerability descriptions, recommendations, verification audit trails, and headless browser XSS execution proof banners. |
| **`ScoreGauge`** | [`ScoreGauge.tsx`](frontend/src/components/features/ScoreGauge.tsx) | Chunky, brutalist 0–100 security score meter with dynamic color tones (Green $\ge 80$, Yellow $50–79$, Red $< 50$) and provisional warning badges. |
| **`ReportPanel`** | [`ReportPanel.tsx`](frontend/src/components/features/ReportPanel.tsx) | Sandboxed HTML report preview rendered via `<iframe sandbox="" srcDoc={...}>` and authenticated blob download. |
| **`StartScan`** | [`StartScan.tsx`](frontend/src/components/features/StartScan.tsx) | Mandatory authorization modal requiring explicit user confirmation before initiating any active security scan. |
