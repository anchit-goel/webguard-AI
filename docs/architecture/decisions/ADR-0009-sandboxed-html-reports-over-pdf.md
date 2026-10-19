# ADR-0009: Sandboxed HTML Reports with Strict CSP over PDF

## Status
Accepted

## Context
Security assessment platforms must produce persistent, shareable audit reports. PDF format was considered due to its portability. However, rendering PDFs from dynamic security data introduces heavy dependencies (e.g. WeasyPrint with complex system libraries like Pango/Cairo, or headless browser print-to-PDF drivers). Furthermore, PDF rendering engines historically contain numerous memory corruption and SSRF vulnerabilities when parsing untrusted HTML/CSS.

## Decision
Generate reports as **standalone, strictly escaped HTML documents** ([`backend/services/reporting.py`](backend/services/reporting.py)) protected by a strict Content Security Policy (`default-src 'none'; style-src 'unsafe-inline'; sandbox`). Inside the frontend console, reports are previewed within an empty sandboxed iframe (`<iframe sandbox="" srcDoc={...}>`).

## Alternatives Considered
1. **PDF Generation via WeasyPrint / ReportLab:** Rejected due to heavy C-library dependencies (Pango, Cairo, GObject) that frequently break cross-platform installation on macOS and Windows.
2. **Plain Markdown / Text Reports:** Lightweight, but lacks visual hierarchy, charts, collapsible evidence sections, and executive styling needed for stakeholder audits.

## Consequences & Trade-offs
### Positive:
- **Zero Heavy C Dependencies:** Pure Python HTML string compilation with zero binary dependencies.
- **Immune to PDF Parser Exploits:** Completely eliminates PDF-engine CVE risks.
- **Sandboxed Execution:** The restrictive CSP and empty iframe sandbox completely neutralize any captured XSS payloads contained in the report.

### Negative:
- **No Native PDF File Export:** Users who require a physical PDF file must use their browser's native "Print to PDF" feature.
