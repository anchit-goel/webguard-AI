"""One-action-at-a-time assessment loop with code-enforced coverage gates."""

import json
import re
import time

from sqlalchemy import select

from backend.agent.provider import OpenAIProvider
from backend.agent.registry import ToolRegistry
from backend.models import AgentAction, Endpoint, Evidence, Finding, ObservedInput, Scan, Target, ToolExecution, now
from tools.scope import RequestPolicy


UUID_RE = re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.I)


def _completed_key(execution):
    return execution.name, json.dumps(execution.arguments, sort_keys=True)


def _options(db, scan):
    target = db.get(Target, scan.target_id)
    executions = list(db.scalars(select(ToolExecution).where(ToolExecution.scan_id == scan.id)))
    done = {_completed_key(item) for item in executions}
    def missing(name, args=None):
        args = args or {}
        return (name, json.dumps(args, sort_keys=True)) not in done
    options = []
    def add(name, args=None):
        options.append({"name": name, "arguments": args or {}})
    for name in ("nmap_scan", "http_analysis", "endpoint_discovery"):
        if missing(name):
            add(name)
    for index, allowed_origin in enumerate(scan.scope["origins"]):
        if allowed_origin.startswith("https://") and missing("tls_analysis", {"origin_index": index}):
            add("tls_analysis", {"origin_index": index})
    discovered = not missing("endpoint_discovery")
    if discovered:
        if scan.state.get("route_candidates") and missing("route_verification"):
            add("route_verification")
        endpoints = list(db.scalars(select(Endpoint).where(Endpoint.scan_id == scan.id)))
        for endpoint in endpoints:
            if endpoint.status_code == 200 and endpoint.method == "GET" and endpoint.url != target.canonical_url:
                if missing("http_analysis", {"endpoint_id": endpoint.id}):
                    add("http_analysis", {"endpoint_id": endpoint.id})
        if missing("parameter_discovery"):
            add("parameter_discovery")
    if not missing("parameter_discovery"):
        inputs = list(db.scalars(select(ObservedInput).where(ObservedInput.scan_id == scan.id, ObservedInput.skip_reason.is_(None))))
        for item in inputs:
            for name in ("test_reflected_xss", "test_sql_injection"):
                if missing(name, {"input_id": item.id}):
                    add(name, {"input_id": item.id})
    finding_rows = list(db.scalars(select(Finding).where(Finding.scan_id == scan.id)))
    browser_attempts = sum(item.name == "verify_finding" and item.arguments.get("browser_verify") for item in executions)
    for finding in finding_rows:
        if finding.status == "potential" and finding.effective_severity in {"CRITICAL", "HIGH", "MEDIUM"}:
            args = {"finding_id": finding.id, "browser_verify": finding.source_type == "HTML_INJECTION_INDICATOR" and browser_attempts < scan.limits.get("browser_attempts", 3)}
            if missing("verify_finding", args):
                add("verify_finding", args)
    required_pending = options
    if not required_pending:
        add("finish_assessment")
    return options


def _compact_state(db, scan, options):
    target = db.get(Target, scan.target_id)
    findings = list(db.scalars(select(Finding).where(Finding.scan_id == scan.id)))
    inputs = list(db.scalars(select(ObservedInput).where(ObservedInput.scan_id == scan.id)))
    endpoints = list(db.scalars(select(Endpoint).where(Endpoint.scan_id == scan.id)))
    executions = list(db.scalars(select(ToolExecution).where(ToolExecution.scan_id == scan.id).order_by(ToolExecution.started_at.desc()).limit(8)))
    return {
        "target": target.canonical_url,
        "allowed_origins": scan.scope["origins"],
        "requests_used": scan.state.get("requests_used", 0),
        "request_limit": scan.limits["requests"],
        "observed_endpoints": [{"id": x.id, "url": x.url, "status_code": x.status_code} for x in endpoints[:40]],
        "observed_inputs": [{"id": x.id, "url": x.url, "parameter": x.parameter, "source": x.source, "method": x.method, "skip_reason": x.skip_reason} for x in inputs[:40]],
        "findings": [{"id": x.id, "type": x.source_type, "name": x.name, "severity": x.effective_severity, "status": x.status, "url": x.url, "parameter": x.parameter, "evidence_ids": x.evidence_ids} for x in findings[:60]],
        "recent_tool_results": [{"name": x.name, "status": x.status, "error": (x.error or "")[:300], "finding_count": len(x.raw_result.get("findings", [])), "evidence_ids": x.evidence_ids} for x in executions],
        "allowed_actions": options,
    }


def _coverage(db, scan):
    executions = list(db.scalars(select(ToolExecution).where(ToolExecution.scan_id == scan.id)))
    by_name = {}
    limitations = []
    required_failed = False
    for item in executions:
        by_name[item.name] = by_name.get(item.name, 0) + 1
        if item.status not in {"success", "skipped"}:
            required_failed = True
            limitations.append(f"{item.name}: {item.status}" + (f" ({item.error[:150]})" if item.error else ""))
    supported = db.scalars(select(ObservedInput).where(ObservedInput.scan_id == scan.id, ObservedInput.skip_reason.is_(None))).all()
    skipped = db.scalars(select(ObservedInput).where(ObservedInput.scan_id == scan.id, ObservedInput.skip_reason.is_not(None))).all()
    if not supported:
        limitations.append("No supported observed GET inputs were available for injection checks")
    for item in skipped:
        limitations.append(f"Skipped {item.method} {item.url} {item.parameter}: {item.skip_reason}")
    return {"attempted_tools": by_name, "limitations": limitations, "required_failed": required_failed, "supported_inputs": len(supported), "skipped_inputs": len(skipped), "requests_used": scan.state.get("requests_used", 0)}


def _grounded(text, db, scan_id):
    identifiers = set(UUID_RE.findall(text))
    if not identifiers:
        return True
    allowed = set(db.scalars(select(Finding.id).where(Finding.scan_id == scan_id)))
    allowed.update(db.scalars(select(Evidence.id).where(Evidence.scan_id == scan_id)))
    return identifiers <= allowed


def run_scan(scan_id, factory, settings, should_cancel, provider=None):
    if provider is None:
        if settings.llm_provider == "gemini":
            from backend.agent.provider import GeminiProvider
            provider = GeminiProvider(settings)
        elif settings.llm_provider in {"local", "heuristic"}:
            from backend.agent.provider import AutonomousHeuristicProvider
            provider = AutonomousHeuristicProvider()
        else:
            provider = OpenAIProvider(settings)
    registry = ToolRegistry(factory, settings)
    with factory() as db:
        scan = db.get(Scan, scan_id)
        deadline = time.monotonic() + scan.limits.get("deadline_seconds", settings.limits.deadline_seconds)
        max_decisions = scan.limits.get("decisions", settings.limits.decisions)
        policy = RequestPolicy(scan.scope["origins"], scan.limits["requests"], scan.limits["requests_per_second"], deadline=deadline, cancelled=should_cancel)
        policy.used = scan.state.get("requests_used", 0)
    invalid_count = 0
    for _ in range(max_decisions):
        if should_cancel():
            return {"status": "cancelled", "finish_reason": "Cancellation requested"}
        if time.monotonic() >= deadline or policy.used >= policy.max_requests:
            return {"status": "partial", "finish_reason": "Deadline or request budget reached"}
        with factory() as db:
            scan = db.get(Scan, scan_id)
            options = _options(db, scan)
            state = _compact_state(db, scan, options)
            sequence = len(list(db.scalars(select(AgentAction.id).where(AgentAction.scan_id == scan_id)))) + 1
        if not options:
            return {"status": "partial", "finish_reason": "No eligible action remains"}
        decision = provider.decide(state, options)
        arguments = {k: v for k, v in decision.arguments.items() if v is not None}
        is_allowed = (
            decision.name == "finish_assessment" and any(x["name"] == "finish_assessment" for x in options)
            and isinstance(arguments.get("summary"), str) and isinstance(arguments.get("coverage_explanation"), str)
            or any(x["name"] == decision.name and x["arguments"] == arguments for x in options)
        )
        with factory.begin() as db:
            action = AgentAction(scan_id=scan_id, sequence=sequence, observation=f"{len(state['findings'])} findings; {state['requests_used']} requests used", rationale=decision.rationale[:500], tool_name=decision.name[:100], arguments=arguments, execution_mode=decision.mode, provider_usage=decision.usage, provider_latency_ms=decision.latency_ms)
            db.add(action); db.flush()
            action_id = action.id
            scan = db.get(Scan, scan_id)
            scan.stage = decision.name[:100]
            scan.state_version += 1
        if not is_allowed:
            invalid_count += 1
            with factory.begin() as db:
                action = db.get(AgentAction, action_id)
                action.outcome = "blocked"
                action.next_summary = "Tool call was not eligible under scan policy"
                action.ended_at = now()
            if invalid_count > settings.limits.retries:
                return {"status": "partial", "finish_reason": "Provider repeatedly requested invalid actions"}
            continue
        invalid_count = 0
        if decision.name == "finish_assessment":
            with factory.begin() as db:
                scan = db.get(Scan, scan_id)
                if not _grounded(arguments["summary"], db, scan_id):
                    raise RuntimeError("Provider summary referenced nonexistent evidence")
                coverage = _coverage(db, scan)
                findings = list(db.scalars(select(Finding).where(Finding.scan_id == scan_id)))
                status_counts = {status: sum(item.status == status for item in findings) for status in ("confirmed", "potential", "needs_review", "informational")}
                counts_text = ", ".join(f"{count} {status}" for status, count in status_counts.items() if count) or "none"
                state = dict(scan.state or {})
                state["agent_summary"] = f"Recorded {len(findings)} findings from executed checks: {counts_text}."
                state["coverage_explanation"] = f"Attempted {sum(coverage['attempted_tools'].values())} tool actions; {len(coverage['limitations'])} coverage limitations or skips recorded."
                scan.state = state
                scan.coverage = coverage
                scan.state_version += 1
                action = db.get(AgentAction, action_id)
                action.outcome = "success"
                action.next_summary = "Assessment finished"
                action.ended_at = now()
                status = "partial" if coverage["required_failed"] else "completed"
            return {"status": status, "finish_reason": "Agent finished supported coverage"}
        try:
            output = registry.execute(scan_id, decision.name, arguments, action_id=action_id, policy=policy)
            outcome = output["status"]
            next_summary = f"{decision.name}: {outcome}; {len(output['result'].get('findings', []))} findings observed"
        except (ValueError, RuntimeError) as error:
            outcome = "blocked"
            next_summary = f"Tool rejected: {error}"
        with factory.begin() as db:
            action = db.get(AgentAction, action_id)
            action.outcome = outcome
            action.next_summary = next_summary[:500]
            action.ended_at = now()
            scan = db.get(Scan, scan_id)
            current_state = dict(scan.state or {})
            current_state["pending_work"] = _options(db, scan)
            scan.state = current_state
            scan.state_version += 1
    return {"status": "partial", "finish_reason": "Agent decision limit reached"}
