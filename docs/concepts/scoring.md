# Deterministic Security Scoring (Policy v1)

> **In this page:** Details WebGuard AI's deterministic scoring heuristic (Policy v1), including severity weights, status multipliers, fingerprint deduplication, null/provisional scoring states, and worked mathematical examples.  
> **Audience:** Security analysts, compliance auditors, and developers.

---

## What is Policy v1?

WebGuard AI employs a deterministic, transparent scoring model denoted as **Policy v1** ([`backend/services/scoring.py`](backend/services/scoring.py)).

### Key Principles:
- **No LLM Score Fabrication:** The Large Language Model does **not** decide or adjust the security score. The score is computed using a purely deterministic mathematical formula in Python.
- **Higher is Better:** The score spans from `0.0` to `100.0`. A score of `100.0` represents the best observed posture (no actionable vulnerabilities detected across the executed checks).
- **Not a Proof of Absolute Safety:** A score of `100.0` signifies only that no vulnerabilities were detected within the bounded scope of the executed checks. It does not certify that the application is secure against unperformed checks or out-of-scope attack vectors.
- **Deduplication by Fingerprint:** Repeated detections of the same vulnerability across identical URLs, methods, and parameters are deduplicated to prevent score distortion.

---

## Scoring Formula & Weights

The calculation proceeds in three stages:

### 1. Severity Weights ($W_s$)
Each finding's effective severity contributes a base weight:

| Effective Severity | Weight ($W_s$) | Description |
|---|---|---|
| **`CRITICAL`** | `10` | Vulnerabilities allowing remote code execution, full auth bypass, or critical exposure. |
| **`HIGH`** | `7` | Verified Reflected XSS or high-impact injection flaws. |
| **`MEDIUM`** | `4` | Potential SQL injection indicators, CSRF risks, or missing core controls. |
| **`LOW`** | `1` | Missing standard security headers (CSP, Referrer-Policy) or weak cookie flags. |
| **`INFO`** | `0` | Server header disclosures or informational observations. |

### 2. Status Multipliers ($M_s$)
The finding's verification status scales its contribution:

| Finding Status | Multiplier ($M_s$) | Rationale |
|---|---|---|
| **`confirmed`** | `1.0` | Definitively confirmed (e.g., browser-verified XSS). Full weight applied. |
| **`potential`** | `0.5` | Plausible vulnerability indicator requiring manual verification. Half weight. |
| **`needs_review`** | `0.25` | Follow-up check did not reproduce; low confidence. Quarter weight. |
| **`informational`** | `0.0` | Informational only. Zero deduction. |
| **`false_positive`** | `0.0` | Human analyst flagged as benign. Zero deduction. |

### 3. Total Risk Points & Final Score Formula

The total risk points across all deduplicated actionable findings are summed:

$$\text{Risk Points} = \sum_{i} \left( W_{s, i} \times M_{s, i} \right)$$

The final security score applies a point cost of $3$:

$$\text{Security Score} = \text{round}\left( \max\left(0,\, 100 - 3 \times \text{Risk Points}\right),\, 1 \right)$$

---

## Overall Risk Classification

The `overall_risk` metric provides an immediate high-level risk indicator:

- **Highest Observed Severity:** If actionable findings exist, `overall_risk` equals the highest effective severity among them (`CRITICAL`, `HIGH`, `MEDIUM`, or `LOW`).
- **`NONE`:** If all executed checks pass with zero actionable findings, `overall_risk` is `NONE`.
- **`UNKNOWN`:** If no security checks succeeded (see below), `overall_risk` is `UNKNOWN`.

---

## Special Scoring States: Null & Provisional

To maintain audit integrity, the scoring engine enforces two special states:

### 1. Null Score (`security_score = null`, `overall_risk = "UNKNOWN"`)
A score is only calculated if **at least one real application security check** (`http_analysis`, `tls_analysis`, `test_reflected_xss`, or `test_sql_injection`) executed with a status of `success` or `partial`.
- If a scan fails before running security tools (e.g., target unreachable, invalid credentials, or only port scanning succeeded), the score is `null` and risk is `UNKNOWN`.
- Port scanning (`nmap_scan`) and crawling (`endpoint_discovery`) alone cannot produce a security score.

### 2. Provisional Flag (`provisional = true`)
Whenever a scan terminates in any state other than `completed` (i.e. `partial`, `failed`, or `cancelled`):
- `provisional` is set to `true`.
- The report and UI display explicit coverage limitation alerts explaining which tools failed or hit budget caps.

---

## Deduplication Logic

Findings are deduplicated using a SHA-256 fingerprint generated from:
- Vulnerability Type
- Canonical URL
- HTTP Method
- Target Parameter Name
- Vulnerability Check Name

When duplicate fingerprints occur within a scan, the engine retains the **strongest evidence record** using the tie-breaker:
$$(\text{Weight}, \text{Multiplier}, \text{Confidence}, \text{ID})$$

---

## Worked Mathematical Examples

### Example A: Clean Target
- **Findings:** None.
- **Risk Points:** $0$
- **Score:** $100 - (3 \times 0) = 100.0$
- **Overall Risk:** `NONE`

---

### Example B: Standard Scan (Reflected XSS + Potential SQLi)
- **Finding 1:** Verified Reflected XSS (`HIGH`, `confirmed`)
  - Weight: $7$, Multiplier: $1.0 \implies 7.0$ points
- **Finding 2:** Database Error Indicator (`MEDIUM`, `potential`)
  - Weight: $4$, Multiplier: $0.5 \implies 2.0$ points
- **Total Risk Points:** $7.0 + 2.0 = 9.0$
- **Score Deduction:** $3 \times 9.0 = 27.0$
- **Security Score:** $100.0 - 27.0 = 73.0$
- **Overall Risk:** `HIGH`

---

### Example C: Heavily Vulnerable Target (Floor at 0.0)
- **Finding 1:** Confirmed RCE (`CRITICAL`, `confirmed`): $10 \times 1.0 = 10.0$
- **Finding 2:** Confirmed SQLi (`CRITICAL`, `confirmed`): $10 \times 1.0 = 10.0$
- **Finding 3:** Confirmed XSS (`HIGH`, `confirmed`): $7 \times 1.0 = 7.0$
- **Finding 4:** Confirmed Auth Bypass (`CRITICAL`, `confirmed`): $10 \times 1.0 = 10.0$
- **Total Risk Points:** $37.0$
- **Calculation:** $100 - (3 \times 37.0) = 100 - 111.0 = -11.0 \implies \mathbf{0.0}$
- **Security Score:** $0.0$
- **Overall Risk:** `CRITICAL`
