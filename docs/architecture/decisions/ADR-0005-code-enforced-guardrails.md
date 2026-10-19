# ADR-0005: Code-Enforced Preconditions vs. Prompt-Only Guardrails

## Status
Accepted

## Context
A major failure mode in LLM agent systems is **prompt drift and guardrail bypassing**. Relying solely on system prompt instructions (e.g., "Do not test inputs until endpoints are crawled") inevitably fails when models encounter complex inputs or subtle prompt injection payloads embedded in web pages.

## Decision
Enforce all assessment preconditions and safety guardrails **strictly in Python code** ([`backend/agent/loop.py: _options`](backend/agent/loop.py)). The function `_options()` evaluates the database state and dynamically computes the exact set of permissible actions. If an action is not permitted by code, it is physically impossible for the model to invoke it.

## Alternatives Considered
1. **Prompt-Only Instructions:** Leaving all tools constantly available and instructing the model when to use them in the prompt. Rejected due to frequent ordering violations and hallucinated parameter targets.
2. **Schema-Level Dynamic Enums:** Used in combination with code gating, dynamically populating parameter and finding IDs into function-call schemas.

## Consequences & Trade-offs
### Positive:
- **Zero Hallucinated IDs:** The model cannot supply non-existent `input_id` or `finding_id` values.
- **Guaranteed Coverage Sequence:** Reconnaissance always precedes fuzzing, and fuzzing always precedes verification.
- **Robust Against Prompt Injection:** Hostile HTML comments in target responses cannot trick the agent into running unauthorized tools.

### Negative:
- **Reduced Flexibility:** The agent cannot choose to skip baseline reconnaissance even if an analyst wanted a fast single-parameter probe.
