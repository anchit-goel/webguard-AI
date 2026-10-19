# Running a Scan

> **Audience**: Security analysts, developers, and QA engineers  
> **Source of Truth**: `backend/routers/scans.py`, `backend/services/scan_worker.py`, `frontend/src/pages/ScanDetail.tsx`

This guide walks you through executing, monitoring, and analyzing an automated security assessment using both the WebGuard AI interactive dashboard and the REST API.

---

## 1. Scan Preconditions & Target Scope

Before launching a scan, ensure your target meets the loopback containment policy:
1. **Host Constraint**: Must resolve strictly to `127.0.0.1` or `localhost`.
2. **Protocol**: Must be `http://` or `https://`.
3. **Availability**: Target port must be actively listening. If scanning an HTTPS target with self-signed certificates, ensure `TLS_CA_FILE` is configured in `.env`.

---

## 2. Running a Scan via the Web Dashboard

### Step 1: Open the New Scan Modal
1. Navigate to the WebGuard AI dashboard at `http://localhost:5173`.
2. Ensure you are signed in.
3. Click the high-contrast **New Scan** button in the header.

### Step 2: Configure Target
1. Enter your target URL. For example:
   ```text
   http://127.0.0.1:3001
   ```
2. The form validates the loopback scope in real time.
3. Click **Launch Security Scan**. You will be automatically redirected to the Scan Detail view.

### Step 3: Monitor Real-Time Reasoning & Actions
The Scan Detail view streams the autonomous Observe-Plan-Act cycle:
- **Scan Header**: Displays target URL, scan state pill (`pending`, `running`, `completed`), duration timer, and overall security score.
- **Decision Feed**: Each card represents a discrete LLM reasoning step:
  - **Thought**: The agent's tactical assessment of current observations.
  - **Action**: Tool invoked (e.g., `analyze_headers`, `crawl_endpoints`, `verify_browser_xss`).
  - **Arguments & Result**: Collapsible inspection drawer showing tool parameters and structured execution outputs.
- **Findings Drawer**: Shows discovered vulnerabilities categorized by severity (`critical`, `high`, `medium`, `low`, `info`) and verification status (`verified`, `potential`, `unverified`).

### Step 4: Cancelling an In-Flight Scan
If a scan is running and you need to abort:
1. Click the **Cancel Scan** button in the top action bar.
2. The worker sets the cancellation flag and cleanly terminates at the next agent iteration.
3. The scan transitions to `cancelled` status and all findings gathered up to the abort point are retained.

---

## 3. Running a Scan via the REST API

Automate scans in CI/CD pipelines or automated testing scripts using the REST API.

### Step 1: Obtain a Bearer Token
```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "SuperSecret1234!"}' | jq -r .access_token)
```

### Step 2: Dispatch Scan Request
```bash
SCAN_RESPONSE=$(curl -s -X POST http://127.0.0.1:8000/api/scans \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"target_url": "http://127.0.0.1:3001"}')

SCAN_ID=$(echo "$SCAN_RESPONSE" | jq -r .id)
echo "Launched Scan ID: $SCAN_ID"
```

### Step 3: Stream Live Actions via Cursor Polling
Poll for new actions incrementally using the `since` cursor:

```bash
CURSOR=0
while true; do
  POLL=$(curl -s -H "Authorization: Bearer $TOKEN" \
    "http://127.0.0.1:8000/api/scans/$SCAN_ID/actions?since=$CURSOR")
  
  COUNT=$(echo "$POLL" | jq '. | length')
  if [ "$COUNT" -gt 0 ]; then
    echo "$POLL" | jq -r '.[] | "[\(.tool_name)] status=\(.status) - \(.created_at)"'
    # Advance cursor to newest action ID
    CURSOR=$(echo "$POLL" | jq '.[-1].id')
  fi

  # Check scan status
  STATUS=$(curl -s -H "Authorization: Bearer $TOKEN" \
    "http://127.0.0.1:8000/api/scans/$SCAN_ID" | jq -r .status)

  if [ "$STATUS" = "completed" ] || [ "$STATUS" = "failed" ] || [ "$STATUS" = "cancelled" ]; then
    echo "Scan terminated with status: $STATUS"
    break
  fi

  sleep 2
done
```

### Step 4: Fetch Final Score and Findings
```bash
# Retrieve Policy v1 score breakdown
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:8000/api/scans/$SCAN_ID/score" | jq .

# Retrieve verified security findings
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:8000/api/scans/$SCAN_ID/findings" | jq .
```

---

## 4. Interpreting Results

Once a scan concludes:
1. **Security Score**: A score between `0` (compromised) and `100` (hardened). Read [Scoring Concepts](../concepts/scoring.md) for calculation details.
2. **Verified Findings**: Findings where headless Chromium intercepted active execution (e.g., XSS dialog events). These represent zero-false-positive vulnerabilities.
3. **Potential Findings**: Findings with strong heuristic evidence (e.g., SQL syntax error strings in response bodies) that require manual penetration tester follow-up.
4. **Informational Findings**: Architectural observations, missing optional headers, or directory listings.
