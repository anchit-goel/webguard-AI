# ADR-0004: Deterministic Policy v1 Scoring vs. LLM Judgment

## Status
Accepted

## Context
Many modern AI security tools prompt an LLM to "evaluate the security of this target and assign a security score from 0 to 100". However, LLM-generated numerical scores suffer from severe non-determinism: identical scan results receive wildly different scores depending on temperature, model version, and prompt phrasing. Furthermore, LLM scoring cannot be audited or explained mathematically.

## Decision
Implement a purely **deterministic, versioned scoring algorithm** (**Policy v1** in [`backend/services/scoring.py`](backend/services/scoring.py)). The LLM planner has zero influence over the security score. The score is computed using explicit weights ($W_s$), status multipliers ($M_s$), and fingerprint deduplication in Python.

## Alternatives Considered
1. **LLM-Judged Scoring:** Prompting the model to output a score in JSON. Rejected due to hallucination risks, non-reproducibility, and lack of mathematical justification.
2. **CVSS v3.1 / v4.0 Full Scoring:** Rejected for this release because automated tools cannot reliably estimate full CVSS vector metrics (such as User Interaction, Scope, Attack Complexity) without human contextual knowledge.

## Consequences & Trade-offs
### Positive:
- **100% Deterministic:** Identical sets of findings always produce the exact same score.
- **Audit Transparency:** Every score deduction can be broken down line-by-line (e.g. "Confirmed XSS: -21 points").
- **Versioned Policy:** Future adjustments can be introduced as Policy v2 without invalidating historical v1 scan audits.

### Negative:
- **Heuristic Nature:** Policy v1 is an academic heuristic rather than an established industry standard like CVSS.
