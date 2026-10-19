# Installation Guide

> **Audience**: Systems engineers, contributors, and security auditors  
> **Prerequisites**: Python 3.11+, Node.js 18+, Git, and a modern POSIX or macOS shell environment.

This guide covers complete installation procedures for WebGuard AI, including system-level security packages, Python dependencies, Playwright browser binaries, and database setup.

---

## 1. System Requirements

| Component | Minimum Version | Recommended | Notes |
| :--- | :--- | :--- | :--- |
| **Python** | 3.11 | 3.12 | Required for backend and agent orchestration |
| **Node.js** | 18.0.0 | 20 LTS | Required for React frontend build tools |
| **Nmap** | 7.80+ | 7.94+ | Optional, required for port & service discovery |
| **Playwright** | Chromium 120+ | Bundled via pip | Required for DOM XSS payload execution |
| **RAM** | 4 GB | 8 GB | Headless Chromium and LLM memory headroom |
| **Storage** | 1 GB free | 5 GB free | For SQLite DB, reports, and browser caches |

---

## 2. System Package Dependencies

### Nmap Network Scanner

WebGuard AI integrates `nmap` via `tools/port_scan.py` to perform fast, bounded loopback port inspection. If `nmap` is not present in `$PATH`, the agent falls back to pure TCP socket probing (`tools/network_probe.py`).

Install Nmap using your platform package manager:

```bash
# macOS (Homebrew)
brew install nmap

# Debian / Ubuntu
sudo apt-get update && sudo apt-get install -y nmap

# Fedora / RHEL
sudo dnf install -y nmap

# Arch Linux
sudo pacman -S nmap
```

Verify your installation:

```bash
nmap --version
```

---

## 3. Python Virtual Environment & Dependencies

Always isolate WebGuard AI dependencies within a Python virtual environment:

```bash
# Clone the repository
git clone https://github.com/anchit-goel/webguard-AI.git
cd WebGuardAI

# Initialize virtual environment
python3.11 -m venv .venv
source .venv/bin/activate

# Upgrade packaging tools
pip install --upgrade pip setuptools wheel

# Install core runtime dependencies
pip install -r requirements.txt
```

### Install Playwright Headless Browser

WebGuard AI requires a headless Chromium binary to simulate user sessions, load reflected pages, and trap JavaScript execution (`alert()`, `confirm()`, `prompt()`):

```bash
playwright install chromium
```

> **Linux Headless Environments**: If running on a headless server without X11 or Wayland, install system graphics libraries required by Chromium:
> ```bash
> playwright install-deps chromium
> ```

---

## 4. Database Setup & Migrations

WebGuard AI uses SQLAlchemy 2.0 and Alembic. By default, it connects to a local SQLite database named `webguard.db` in the repository root.

Run migrations to create the schema (scans, decisions, actions, findings, user accounts, and report records):

```bash
alembic upgrade head
```

Verify that `webguard.db` was created:

```bash
ls -la webguard.db
```

### Create Administrator Account

WebGuard AI requires authentication for all API and dashboard operations. Passwords are encrypted using Argon2id with 32-byte salts. Passwords must be at least 12 characters long:

```bash
python -m backend.auth create-user admin admin@webguard.internal "P@ssw0rdSecure2026!"
```

To list or reset user accounts:

```bash
# List all registered users
python -m backend.auth list-users

# Reset password
python -m backend.auth reset-password admin "NewSecurePassphrase123!"
```

---

## 5. Frontend Dashboard Installation

The frontend user interface is built with Vite and React:

```bash
cd frontend
npm install
cd ..
```

To verify frontend build integrity:

```bash
cd frontend
npm run build
cd ..
```

---

## 6. Verification & Self-Test

Run automated unit and integration tests to confirm all subsystems are operational:

```bash
# Run backend test suite (67 tests)
pytest -v

# Run frontend unit tests (28 tests)
cd frontend && npm test -- --run && cd ..
```

---

## 7. Docker Installation

If you prefer containerized deployment, WebGuard AI provides a `Dockerfile` and `compose.demo.yml`:

```bash
# Build and run WebGuard AI stack with demo lab
docker compose -f compose.demo.yml up --build
```

The container automatically sets up Python, Playwright dependencies, and seeds the SQLite database.
