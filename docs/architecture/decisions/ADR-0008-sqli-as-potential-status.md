# ADR-0008: Restricting SQL Injection Findings to "Potential" Status

## Status
Accepted

## Context
Automated security tools that attempt to confirm SQL injection vulnerabilities often escalate from diagnostic quotes to active database exploitation—such as `UNION SELECT` queries, blind boolean extraction, or sleep delays (`pg_sleep()`, `WAITFOR DELAY`). While this proves exploitability, it risks database corruption, denial of service, lock contention, and unintentional data extraction.

## Decision
Enforce that all SQL injection indicators detected by WebGuard AI remain **strictly classified as `potential`** ([`backend/services/verification.py`](backend/services/verification.py)). Even when a single-quote probe reproduces distinct database syntax errors (SQLite, PostgreSQL, MySQL), the finding status remains `potential`, and manual analyst review is marked as required (`review_required = True`).

## Alternatives Considered
1. **Automated Data Extraction / Exploitation (SQLMap style):** Rejected due to the high risk of damaging test databases and violating non-destructive assessment policies.
2. **Time-Based Blind SQLi Injections:** Rejected because timing probes on local single-threaded servers introduce severe flakiness and high scan latency.

## Consequences & Trade-offs
### Positive:
- **Non-Destructive Guarantee:** WebGuard AI can be safely run against active local development databases without risk of table corruption or data deletion.
- **Accurate Labeling:** Distinguishes between proven code execution (XSS) and error disclosures that strongly indicate SQL injection risks.

### Negative:
- **Requires Human Review:** Security analysts must manually verify whether the indicated database error is exploitable in the target's specific architecture.
