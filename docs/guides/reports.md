# Generating & Downloading Reports

> **Audience**: Security auditors, compliance officers, and engineering managers  
> **Source of Truth**: `backend/services/reporting.py`, `backend/routers/scans.py`, `backend/models.py`

WebGuard AI generates comprehensive, self-contained HTML audit reports for every completed scan. These reports provide both executive-level scoring metrics and deep-technical vulnerability reproduction evidence.

---

## 1. Report Architecture & Sandboxing

Audit reports are intentionally designed as standalone HTML documents rather than PDF exports. Because reports include untrusted exploit payloads (such as raw JavaScript vectors and SQL injection queries) captured from target responses, the reporting engine enforces strict sandboxing:

```
┌─────────────────────────────────────────────────────────────┐
│                 WebGuard AI Report Sandbox                  │
├─────────────────────────────────────────────────────────────┤
│ HTTP Headers:                                               │
│ Content-Type: text/html; charset=utf-8                      │
│ Content-Security-Policy: default-src 'none';                │
│                          style-src 'unsafe-inline';         │
│                          sandbox;                           │
│ Content-Disposition: attachment; filename="report_*.html"   │
├─────────────────────────────────────────────────────────────┤
│ Body:                                                       │
│ - Semantic HTML + inline scoped CSS                         │
│ - All captured payloads passed through html.escape()        │
│ - Zero external script, image, or font dependencies         │
└─────────────────────────────────────────────────────────────┘
```

See [ADR-0009: Sandboxed HTML Reports over PDF](../architecture/decisions/ADR-0009-sandboxed-html-reports-over-pdf.md) for full design rationale.

---

## 2. Report Sections

Every generated report contains five structured sections:

1. **Executive Summary**:
   - Overall Security Score ($0 - 100$) calculated via Policy v1.
   - Scan metadata: Target URL, Start Time, Completion Time, Total Duration.
   - High-level vulnerability distribution (Critical, High, Medium, Low, Info).
2. **Verification Ledger**:
   - Clear distinction between **Verified** (confirmed active execution) and **Potential** (heuristic signal) findings.
   - Breakdown of deduplicated finding fingerprints.
3. **Target Profile & Footprint**:
   - Active ports and detected service banners.
   - TLS cipher suites, certificate expiration date, and Subject Alternative Names (SANs).
   - HTTP response headers and security posture (CSP, HSTS, X-Frame-Options, Cookie security).
4. **Vulnerability Details & Proof-of-Concept**:
   - CWE ID and OWASP Top 10 category.
   - Full target endpoint URL and HTTP method.
   - Parameter name and the exact payload that triggered the finding.
   - Sanitized evidence log (e.g., captured Playwright dialog text or database error string).
   - Concrete, vendor-neutral remediation guidance.
5. **Agent Audit Trail**:
   - Chronological ledger of every Observe-Plan-Act decision made by the LLM during the assessment.

---

## 3. Viewing Reports in the Web Dashboard

1. Navigate to the **Scan Detail** view for any completed scan.
2. Click the **Audit Report** tab or button in the upper right.
3. An interactive modal opens, rendering the report inside an isolated, sandboxed iframe:
   ```tsx
   <iframe
     src={`/api/scans/${scanId}/report`}
     sandbox="allow-same-origin"
     className="w-full h-[80vh] border-2 border-black"
   />
   ```
4. Click **Download Report** to save the standalone `.html` file locally.

---

## 4. Generating & Downloading via the API

### Download Report File
To download the generated HTML report file directly:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:8000/api/scans/<scan_id>/report \
  --output audit_report.html
```

### Inspect Raw Report Metadata (JSON)
To inspect report metadata and stored disk location programmatically:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:8000/api/scans/<scan_id>/report/meta | jq .
```

Example response:
```json
{
  "scan_id": 42,
  "file_path": "reports/report_42.html",
  "score": 45,
  "total_findings": 3,
  "verified_count": 1,
  "generated_at": "2026-10-19T20:15:00Z"
}
```

---

## 5. Storage & Retention

Generated reports are persisted in the directory defined by `REPORT_DIR` (defaults to `reports/` in the workspace root). The database stores the relative file path in the `reports` table. Reports are retained until explicitly removed by the administrator.
