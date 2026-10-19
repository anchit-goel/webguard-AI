# ADR-0010: Incremental Cursor Polling over WebSockets / Server-Sent Events

## Status
Accepted

## Context
The frontend console requires near real-time updates as the agent executes actions, discovers endpoints, and registers findings. Persistent full-duplex protocols (WebSockets) or unidirectional streams (Server-Sent Events) are common choices for live feeds.

However, WebSockets require persistent TCP connections, stateful connection managers, reconnection handling, proxy configuration complexities, and heartbeats. If a WebSocket connection drops during a scan, recovering missed messages requires building an incremental replay buffer anyway.

## Decision
Implement live timeline streaming using **incremental HTTP cursor polling** ([`frontend/src/hooks/useScanActions.ts`](frontend/src/hooks/useScanActions.ts)). The frontend polls `GET /api/scans/{id}/actions?after_sequence=N` every 2 seconds. The client maintains the sequence cursor in a React ref, automatically rewinding to earlier sequences if mid-execution actions are detected, and stops polling once the scan reaches a terminal status.

## Alternatives Considered
1. **WebSockets (`ws://`):** Rejected due to proxy complexity, connection drop handling, and stateful socket management overhead on the server.
2. **Server-Sent Events (SSE):** Simpler than WebSockets, but still requires open HTTP/1.1 connections that consume uvicorn worker threads when running with single-worker concurrency.

## Consequences & Trade-offs
### Positive:
- **Stateless Server Architecture:** The backend remains purely RESTful; any HTTP request can be handled without maintaining long-lived socket state.
- **Resilient Reconnection:** Tab switching, browser refreshes, or network glitches naturally recover by querying from the stored sequence cursor.
- **Zero Proxy Incompatibilities:** Standard HTTP GET requests seamlessly traverse corporate proxies and Vite dev server reverse proxies.

### Negative:
- **Slight Update Latency:** Updates arrive in 2-second polling intervals rather than sub-100ms push latency.
