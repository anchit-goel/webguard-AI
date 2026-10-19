# Quickstart Guide

> **Audience**: First-time users and security evaluators  
> **Prerequisites**: Python 3.11+, Node.js 18+, Git, and an OpenAI or Gemini API key (or local LLM).

This guide walks you through launching WebGuard AI, starting the included vulnerable demo labs, running your first automated security assessment, and viewing the verified findings in under 5 minutes.

---

## 1. Clone & Setup Backend

WebGuard AI runs locally on your machine. Clone the repository and configure the Python virtual environment:

```bash
# Clone repository
git clone https://github.com/anchit-goel/webguard-AI.git
cd WebGuardAI

# Create virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install backend dependencies & Playwright browser
pip install -r requirements.txt
playwright install chromium
```

> **Note**: Playwright Chromium is strictly required for active DOM-based XSS verification. WebGuard AI uses headless Chromium to intercept JavaScript `alert()` and `confirm()` dialogs triggered by simulated payloads.

---

## 2. Configure Environment

Copy the example environment template and configure your LLM provider key:

```bash
cp .env.example .env
```

Open `.env` in your editor and configure your LLM provider credentials:

```dotenv
# Select provider: openai, gemini, or local
LLM_PROVIDER=gemini
LLM_MODEL=gemini-2.5-flash
LLM_API_KEY=your_gemini_api_key_here

# SQLite database path (default: webguard.db in workspace root)
DATABASE_URL=sqlite:///webguard.db
```

Initialize database tables and create an administrative user account:

```bash
# Apply database migrations
alembic upgrade head

# Create an admin user (password must be at least 12 characters)
python -m backend.auth create-user admin admin@example.com "SuperSecret1234!"
```

---

## 3. Install & Build Frontend

The frontend is built with React 18, Vite 6, TypeScript, and Neo-Brutalist design tokens.

```bash
cd frontend
npm install
cd ..
```

---

## 4. Run the Full Stack with Demo Labs

WebGuard AI includes two built-in vulnerable target services designed for testing without risking external infrastructure:
- **XSS & SQLi Lab** (`demo.xss_lab`): Runs on `http://127.0.0.1:3001`
- **TLS & Certificate Lab** (`demo.https_lab`): Runs on `https://127.0.0.1:3443`

Launch everything simultaneously using the provided startup script:

```bash
./start_demo.sh
```

Alternatively, launch each service in separate terminal tabs:

```bash
# Tab 1: Vulnerable Demo Target (HTTP)
python -m demo.xss_lab

# Tab 2: Backend API Service (port 8000)
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1

# Tab 3: React Frontend (port 5173)
cd frontend && npm run dev
```

---

## 5. Execute Your First Scan

### Option A: Via the Web Dashboard

1. Navigate to **`http://localhost:5173`** in your browser.
2. Sign in with the credentials created in Step 2:
   - **Username**: `admin`
   - **Password**: `SuperSecret1234!`
3. On the Dashboard, click **New Scan**.
4. In the Target URL field, enter the demo lab address:
   ```text
   http://127.0.0.1:3001
   ```
5. Click **Launch Security Scan**.
6. Watch the **Live Decision Feed**:
   - The agent inspects HTTP headers (`analyze_headers`).
   - The agent crawls endpoints (`crawl_endpoints`).
   - The agent fuzzes query parameters (`fuzz_parameters`).
   - The agent validates reflection and spawns headless Playwright to confirm XSS execution (`verify_browser_xss`).
   - The agent invokes Policy v1 to compute the deterministic score.
7. Click **Audit Report** once complete to view or export the sandboxed HTML report.

---

### Option B: Via Command Line (cURL)

Authenticate and launch a scan programmatically:

```bash
# 1. Log in and capture Bearer token
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "SuperSecret1234!"}' | jq -r .access_token)

# 2. Launch scan against demo lab
SCAN_ID=$(curl -s -X POST http://127.0.0.1:8000/api/scans \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"target_url": "http://127.0.0.1:3001"}' | jq -r .id)

echo "Scan initiated with ID: $SCAN_ID"

# 3. Poll scan status until completed
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:8000/api/scans/$SCAN_ID" | jq '{status: .status, score: .score}'
```

---

## Next Steps

- Explore [Installation Guide](installation.md) for Nmap setup and Docker deployment.
- Review [Configuration Guide](configuration.md) to tune request rates, timeouts, and LLM providers.
- Learn about [Agent Loop Concepts](../concepts/agent-loop.md) and [Findings & Verification](../concepts/findings-and-verification.md).
