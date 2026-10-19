# Deployment Guide

> **Audience**: DevOps engineers, system administrators, and infrastructure architects  
> **Source of Truth**: `Dockerfile`, `compose.demo.yml`, `scripts/start_demo.sh`, `backend/config.py`

This guide explains how to package, deploy, and operationalize WebGuard AI in production environments, using either Docker containerization or system services behind a reverse proxy.

---

## 1. Containerized Deployment (Docker Compose)

WebGuard AI provides a production-ready `Dockerfile` and a Docker Compose definition (`compose.demo.yml`) with pre-packaged Nmap and Playwright system dependencies.

### Inspect the Compose Configuration

```yaml
services:
  webguard-demo:
    build: .
    command: ["/bin/sh", "/app/scripts/start_demo.sh"]
    ports:
      - "127.0.0.1:8000:8000"
    environment:
      DATABASE_URL: sqlite:////data/webguard.db
      REPORT_DIR: /data/reports
      FRONTEND_ORIGINS: ${FRONTEND_ORIGINS:-http://127.0.0.1:5173}
      LLM_PROVIDER: gemini
      LLM_MODEL: ${LLM_MODEL:-gemini-2.5-flash}
      LLM_API_KEY: ${LLM_API_KEY}
    volumes:
      - webguard_data:/data

volumes:
  webguard_data:
```

### Launching the Container

1. Ensure your `.env` contains valid LLM provider credentials.
2. Build and launch:
   ```bash
   docker compose -f compose.demo.yml up --build -d
   ```
3. Initialize the database and create the initial administrator inside the running container:
   ```bash
   docker compose -f compose.demo.yml exec webguard-demo alembic upgrade head
   docker compose -f compose.demo.yml exec webguard-demo python -m backend.auth create-user admin admin@example.com "SuperSecret1234!"
   ```

---

## 2. Bare-Metal & Virtual Machine Deployment

For maximum scanning performance and direct local network isolation, deploy WebGuard AI as a system service.

### Step 1: System Service (Systemd)

Create `/etc/systemd/system/webguard-backend.service`:

```ini
[Unit]
Description=WebGuard AI FastAPI Backend
After=network.target

[Service]
User=webguard
Group=webguard
WorkingDirectory=/opt/webguard
EnvironmentFile=/opt/webguard/.env
ExecStart=/opt/webguard/.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Enable and start the service:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now webguard-backend
```

### Step 2: Build & Host the Frontend Dashboard

Build static production assets from the `frontend/` directory:

```bash
cd /opt/webguard/frontend
npm ci
npm run build
```
This generates the optimized bundle in `/opt/webguard/frontend/dist/`.

---

## 3. Reverse Proxy Configuration (Nginx)

Place Nginx in front of WebGuard AI to terminate TLS and route API and static frontend requests cleanly:

```nginx
server {
    listen 443 ssl http2;
    server_name webguard.internal;

    ssl_certificate /etc/ssl/certs/webguard.crt;
    ssl_certificate_key /etc/ssl/private/webguard.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    # Static React frontend
    location / {
        root /opt/webguard/frontend/dist;
        try_files $uri $uri/ /index.html;
    }

    # API reverse proxy
    location /api/ {
        proxy_pass http://127.0.0.1:8000/api/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Buffer settings for streaming report downloads
        proxy_buffering off;
        proxy_read_timeout 300s;
    }
}
```

---

## 4. PostgreSQL Database Integration

While SQLite is the default, WebGuard AI supports PostgreSQL out of the box for multi-user or high-concurrency environments.

1. Ensure `psycopg` is installed:
   ```bash
   pip install "psycopg[binary]"
   ```
2. Configure `DATABASE_URL` in `.env`:
   ```dotenv
   DATABASE_URL=postgresql+psycopg://webguard:secure_password@127.0.0.1:5432/webguard_db
   ```
3. Run migrations against Postgres:
   ```bash
   alembic upgrade head
   ```

---

## 5. Security Checklist for Deployment

- [ ] **Loopback Guarantee**: Ensure target applications to be assessed run locally or are securely tunneled to `127.0.0.1`.
- [ ] **Worker Concurrency**: Ensure `workers=1` on Uvicorn. The `ScanWorker` queue expects a single process to maintain serial execution guarantees.
- [ ] **Browser Dependencies**: Verify `playwright install chromium` has been run and system graphics libraries are installed.
- [ ] **Filesystem Permissions**: Ensure the `reports/` folder has read/write permissions for the application user.
