# Demo Labs Reference

> **Audience**: Testers, security researchers, and developers exploring vulnerability detection  
> **Source of Truth**: `demo/xss_lab.py`, `demo/https_lab.py`, `demo/sqlite_examples.py`, `demo/tls_certificates.py`

WebGuard AI includes two standalone, loopback-only vulnerable services in the `demo/` package. These targets allow you to test and verify every agent capability—from HTTP header analysis and reflected XSS browser confirmation to SQL error injection and TLS cipher inspection—in an isolated local sandbox.

---

## 1. Web Reflection & Vulnerability Lab (`demo.xss_lab`)

The reflection lab simulates a vulnerable web application serving both vulnerable and securely mitigated variants of standard web features.

### Launching the Lab
```bash
python -m demo.xss_lab
```
*Listens on: `http://127.0.0.1:3001`*

### Route Map & Vulnerability Scenarios

| Route | Vulnerability Class | Expected Status | Description & Exploitation Mechanics |
| :--- | :--- | :--- | :--- |
| `/` | Informational | Safe | Landing index listing all demo scenarios and test forms. |
| `/unsafe?q=<payload>` | Reflected Cross-Site Scripting (XSS) | **Verified** | Reflects the `q` parameter directly into raw HTML without encoding: `<body>Search: {value}</body>`. Headless Playwright confirms DOM execution of `<script>alert(1)</script>` or `<img src=x onerror=alert(1)>`. |
| `/safe?q=<payload>` | Mitigation Verification | Safe | Sanitizes `q` using Python's `html.escape()`. Agent confirms reflection is benign text and marks it non-exploitable. |
| `/sql` | Informational | Safe | Interactive comparison form for raw SQLite string interpolation vs parameterized queries. |
| `/sql/unsafe?q=<payload>` | SQL Injection (SQLi) | **Potential** | Interpolates `q` directly into an in-memory SQLite query: `SELECT id, name FROM products WHERE name LIKE '%{value}%'`. Payloads like `' OR 1=1 --` trigger SQLite syntax or runtime errors. Returns `potential` status. |
| `/sql/safe?q=<payload>` | Mitigation Verification | Safe | Executes parameterized query `SELECT id, name FROM products WHERE name LIKE ?`. Confirms robustness against SQL meta-characters. |
| `/cookies/weak` | Insecure Cookie Attributes | Medium Finding | Sets header `Set-Cookie: demo_session=weak-example; Path=/cookies/weak`. Triggers findings for missing `Secure`, `HttpOnly`, and `SameSite` flags. |
| `/cookies/secure` | Secure Cookie Verification | Safe | Sets header `Set-Cookie: demo_session=configured-example; Path=/cookies/secure; Secure; HttpOnly; SameSite=Lax`. Passes security checks. |
| `/json?q=<payload>` | API Content Type | Safe | Returns `application/json` payload `{"q": value}` demonstrating correct MIME type handling. |

---

## 2. Local TLS & Certificate Lab (`demo.https_lab`)

The HTTPS lab serves an encrypted TLS test service over loopback using an automatically generated Certificate Authority (CA) and server leaf certificate.

### Launching the Lab
```bash
python -m demo.https_lab
```
*Listens on: `https://127.0.0.1:3443`*

### Certificate Generation
Certificates are generated under `demo/certs/` (or the directory defined by `LAB_CERT_DIR` in `demo/tls_certificates.py`):
1. **Root CA**: Self-signed Certificate Authority certificate and private key.
2. **Server Leaf**: Subject Alternative Name (SAN) certificate issued for `127.0.0.1` and `localhost`.

To regenerate expired or missing certificates:
```bash
python -m demo.https_lab --renew
```

### Validating TLS via Built-in CLI Probe
WebGuard AI includes a dedicated verification script to validate certificate chains and TLS protocols:
```bash
python -m demo.check_tls
```

### Scanning the TLS Lab with WebGuard AI
To scan `https://127.0.0.1:3443`, configure the custom CA path and allowed HTTPS origins in `.env`:
```dotenv
TLS_CA_FILE=demo/certs/ca.pem
ALLOWED_HTTPS_ORIGINS=https://127.0.0.1:3443
```
Then launch a scan targeting `https://127.0.0.1:3443`. The agent will:
1. Probe TLS handshake and protocol versions (`tools/tls_inspector.py`).
2. Verify certificate validity, expiration dates, and SAN bindings.
3. Check for Strict-Transport-Security (HSTS) headers.

---

## 3. Running Both Labs Simultaneously

To run all demo components together in a single command, use `start_demo.sh`:

```bash
./start_demo.sh
```

This script initiates:
- `demo.xss_lab` on `http://127.0.0.1:3001`
- `demo.https_lab` on `https://127.0.0.1:3443`
- `uvicorn backend.main:app` on `http://127.0.0.1:8000`
- Vite frontend dev server on `http://localhost:5173`
