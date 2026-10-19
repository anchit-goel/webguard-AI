# Troubleshooting Guide

> **Audience**: Operators, developers, and administrators encountering setup or runtime issues  
> **Source of Truth**: Exception handlers and validation checks in `backend/`, `tools/`, and `demo/`

This guide addresses common error messages, root causes, and verified solutions derived directly from the WebGuard AI codebase.

---

## 1. Scope & Target Rejection

### Error: `400 Bad Request: Target must resolve to a loopback address (127.0.0.1 or localhost)`

**Cause**: WebGuard AI enforces a hard-coded security boundary in `backend/agent/scope.py`. Target URLs pointing to public domains (`example.com`), cloud IP addresses, or local area network subnets (`192.168.x.x`, `10.x.x.x`) are rejected immediately.

**Solution**:
1. Scan local development servers bound to `127.0.0.1` or `localhost`.
2. For reverse proxies or containerized targets, forward their ports to `127.0.0.1`:
   ```bash
   ssh -L 8080:localhost:8080 user@remote-staging-box
   ```
   Then target `http://127.0.0.1:8080`.
3. Do not attempt to bypass loopback validation in production code. See [ADR-0006: Loopback-Only Scope](../architecture/decisions/ADR-0006-loopback-only-scope.md) for rationale.

---

## 2. Browser Verification & Playwright Errors

### Error: `Executable doesn't exist at /Users/.../Library/Caches/ms-playwright/chromium-...`

**Cause**: Headless Chromium was not installed during the initial environment setup. While backend unit tests mock the browser, active scans require the physical browser binary.

**Solution**:
Activate your virtual environment and install the Chromium browser engine:
```bash
source .venv/bin/activate
playwright install chromium
```

On headless Linux distributions (e.g., Ubuntu Server or Docker), also install missing system shared libraries:
```bash
playwright install-deps chromium
```

---

## 3. LLM Provider & Authentication Failures

### Error: `Gemini Provider Error: 403 Forbidden` or `API key not valid`

**Cause**: `LLM_API_KEY` is missing, misconfigured, or has expired.

**Solution**:
1. Verify `.env` contains a valid key:
   ```dotenv
   LLM_PROVIDER=gemini
   LLM_MODEL=gemini-2.5-flash
   LLM_API_KEY=AIzaSy...
   ```
2. Test your key with a direct curl invocation:
   ```bash
   curl -H "Content-Type: application/json" \
     -d '{"contents":[{"parts":[{"text":"ping"}]}]}' \
     "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$LLM_API_KEY"
   ```

### Error: `Local LLM connection refused at http://localhost:11434/v1`

**Cause**: `LLM_PROVIDER=local` is set, but the local inference server (Ollama, vLLM, or LM Studio) is not running.

**Solution**:
1. Ensure Ollama is running and has the target model pulled:
   ```bash
   ollama run llama3.1:8b
   ```
2. Confirm the endpoint responds to health checks:
   ```bash
   curl http://localhost:11434/v1/models
   ```

---

## 4. Scan Queue & Serial Worker Conflicts

### Error: `409 Conflict: A scan is already running`

**Cause**: WebGuard AI implements a strict single-worker serial queue (`backend/services/scan_worker.py`). To prevent resource exhaustion, race conditions, and denial-of-service on local targets, only one scan is permitted to execute at any given moment.

**Solution**:
1. Check the active scan status in the Web Dashboard or via API:
   ```bash
   curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8000/api/scans
   ```
2. If an active scan is stalled or no longer needed, cancel it:
   ```bash
   curl -X POST -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8000/api/scans/<scan_id>/cancel
   ```
3. If the server was forcefully killed (`SIGKILL`) while a scan was executing, restart the server; `ScanWorker.recover_interrupted()` will automatically mark zombie scans as `failed` on startup.

---

## 5. Port Conflicts & Server Binding

### Error: `[Errno 48] Address already in use`

WebGuard AI and its demo targets bind to predictable local ports:

| Port | Service | Process |
| :--- | :--- | :--- |
| `8000` | FastAPI Backend API | `uvicorn backend.main:app` |
| `5173` | React Dashboard | `npm run dev` (Vite) |
| `3001` | Vulnerable Demo Lab (HTTP) | `python -m demo.xss_lab` |
| `3443` | Vulnerable Demo Lab (HTTPS) | `python -m demo.https_lab` |

**Solution**:
Find and terminate any orphaned processes occupying these ports:
```bash
# Locate process on port 8000 or 3001
lsof -i :8000
lsof -i :3001

# Terminate process by PID
kill -9 <PID>
```

---

## 6. Port Scan & Nmap Warnings

### Warning in logs: `nmap not found in system PATH. Falling back to basic socket probe.`

**Cause**: The tool `tools/port_scan.py` attempted to call `nmap`, but the binary was not detected.

**Solution**:
This is non-fatal: the agent automatically falls back to native Python socket polling (`tools/network_probe.py`). However, for faster and more comprehensive port discovery, install system Nmap:
```bash
# macOS
brew install nmap

# Ubuntu / Debian
sudo apt-get install -y nmap
```

---

## 7. CORS Rejection in Frontend

### Error: `Access to XMLHttpRequest blocked by CORS policy`

**Cause**: The frontend is running on an origin not listed in the backend's `FRONTEND_ORIGINS` setting.

**Solution**:
1. Check the origin your browser is connecting from (e.g., `http://localhost:5173` vs `http://127.0.0.1:5173`).
2. Update `.env` to include both:
   ```dotenv
   FRONTEND_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
   ```
3. Restart the FastAPI backend server.
