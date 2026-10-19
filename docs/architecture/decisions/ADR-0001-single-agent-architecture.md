# ADR-0001: Single Security Assessment Agent Architecture

## Status
Accepted

## Context
When designing WebGuard AI, multi-agent frameworks (such as AutoGen, CrewAI, or multi-role agent clusters with dedicated "Recon Agent", "Exploiter Agent", and "Reporter Agent") were considered. In multi-agent systems, agents pass natural language messages back and forth, delegating sub-tasks across agent boundaries.

However, web application penetration testing requires strict coordination, shared state, tightly metered request budgets, and deterministic execution sequences. Multi-agent communication introduces high token consumption, unpredictable message routing, difficulty in synchronizing rate limits, and non-deterministic error recovery.

## Decision
Implement a single, centralized **Security Assessment Agent** governed by a deterministic state machine in [`backend/agent/loop.py`](backend/agent/loop.py). The agent maintains a shared assessment state, selects discrete tools from a validated registry, and executes one tool at a time within a single execution thread.

## Alternatives Considered
1. **Multi-Agent Swarm (Recon / Attacker / Analyst Agents):** Rejected due to high token cost, coordination latency, race conditions on shared request limits, and lack of deterministic reproducibility.
2. **Heavy Agent Frameworks (LangChain / AutoGen / CrewAI):** Rejected to eliminate heavy third-party dependencies, ensure full transparency, and maintain complete control over prompts, schemas, and error recovery.

## Consequences & Trade-offs
### Positive:
- **Deterministic State & Budgets:** A single loop directly tracks total HTTP requests and elapsed deadlines without inter-agent coordination overhead.
- **Traceability:** Creates a clean, linear action trace (`AgentAction.sequence = 1, 2, 3...`) easily consumed by auditors and the frontend timeline.
- **Minimal Dependencies:** Zero reliance on heavyweight, fast-changing agent frameworks.

### Negative:
- **No Concurrency Within an Assessment:** The agent cannot run port scanning and route crawling simultaneously within a single scan.
