"""Validated tool dispatch. The model supplies IDs, never untrusted URLs or payloads."""

from datetime import datetime, timezone
import hashlib
import json
import re
from urllib.parse import urljoin, urlsplit

from sqlalchemy import select

from backend.config import origin
from backend.models import Endpoint, Evidence, Finding, ObservedInput, Scan, Target, ToolExecution
from backend.services.verification import apply_verification
from backend.services.scoring import refresh_scan_score
from tools.endpoint_discovery import discover_endpoints, verify_route_candidates
from tools.finding_verifier import verify_finding
from tools.http_analyzer import analyze_http
from tools.input_testing import select_supported_inputs
from tools.nmap_scanner import scan_target
from tools.parameter_discovery import discover_parameters
from tools.scope import BudgetExceeded, RequestPolicy, ScopeViolation, use_policy
from tools.sqli_detector import test_sql_injection
from tools.tls_analyzer import analyze_tls
from tools.xss_detector import test_reflected_xss


TOOL_ARGUMENTS = {
    "nmap_scan": set(),
    "http_analysis": {"endpoint_id"},
    "tls_analysis": {"origin_index"},
    "endpoint_discovery": set(),
    "route_verification": set(),
    "parameter_discovery": set(),
    "test_reflected_xss": {"input_id"},
    "test_sql_injection": {"input_id"},
    "verify_finding": {"finding_id", "browser_verify"},
}


def normalize_status(raw):
    status = raw.get("status", "error") if isinstance(raw, dict) else "error"
    if status == "success" and (
        any(item.get("error") for item in raw.get("endpoints", []))
        or any(item.get("classification") == "request_failed" for item in raw.get("results", []))
        or bool(raw.get("request_errors"))
        or raw.get("checks", {}).get("HTTP methods", {}).get("status") == "check_failed"
    ):
        return "partial"
    return {"completed": "success", "failed": "error", "not_configured": "success"}.get(status, status if status in {"success", "partial", "error", "blocked", "skipped", "unsupported", "unavailable"} else "error")


def _sanitize(value, redactions, key=""):
    if any(word in key.lower() for word in ("password", "authorization", "api_key", "secret", "token_hash", "set-cookie")):
        redactions.append(key)
        return "[redacted]"
    if isinstance(value, dict):
        return {str(k)[:100]: _sanitize(v, redactions, str(k)) for k, v in list(value.items())[:100]}
    if isinstance(value, list):
        return [_sanitize(item, redactions, key) for item in value[:100]]
    if isinstance(value, str):
        cleaned = re.sub(r"(?i)\b(password|passwd|secret|token|session(?:id)?|api_key|apikey|authorization|credential)=([^&\s\"'<>]+)",
                         lambda match: match.group(1) + "=[redacted]", value)
        if cleaned != value:
            redactions.append(key or "text")
        return cleaned[:4096] + ("...[truncated]" if len(cleaned) > 4096 else "")
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)[:4096]


def _finding_url(call_url, item):
    endpoint = item.get("endpoint") or call_url
    url = urljoin(call_url, endpoint)
    if urlsplit(url).path == urlsplit(call_url).path and not urlsplit(url).query:
        url = urlsplit(url)._replace(query=urlsplit(call_url).query).geturl()
    return url


def _in_scope(url, allowed):
    try:
        return origin(url) in allowed
    except (ValueError, TypeError):
        return False


def _fingerprint(item, url):
    parts = [item.get("type"), url, "GET", item.get("parameter"), item.get("name")]
    if item.get("type") == "COOKIE_SECURITY":
        parts.append(item.get("evidence"))
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()


class ToolRegistry:
    def __init__(self, session_factory, settings):
        self.session_factory = session_factory
        self.settings = settings

    def _load(self, scan_id, name, arguments):
        if name not in TOOL_ARGUMENTS or not isinstance(arguments, dict):
            raise ValueError("Unknown tool or malformed arguments")
        allowed = TOOL_ARGUMENTS[name]
        if set(arguments) - allowed:
            raise ValueError("Unexpected tool arguments")
        required = {"input_id"} if name.startswith("test_") else {"finding_id"} if name == "verify_finding" else {"origin_index"} if name == "tls_analysis" else set()
        if not required <= set(arguments):
            raise ValueError("Missing trusted record ID")
        if name == "verify_finding" and "browser_verify" in arguments and type(arguments["browser_verify"]) is not bool:
            raise ValueError("browser_verify must be boolean")
        if any(type(arguments[k]) is not str or len(arguments[k]) != 36 for k in ("input_id", "endpoint_id", "finding_id") if k in arguments):
            raise ValueError("Record IDs must be UUID strings")
        if name == "tls_analysis" and type(arguments.get("origin_index")) is not int:
            raise ValueError("TLS origin index must be an integer")
        with self.session_factory() as db:
            scan = db.get(Scan, scan_id)
            if scan is None:
                raise ValueError("Scan does not exist")
            target = db.get(Target, scan.target_id)
            if target is None or target.owner_id != scan.owner_id:
                raise ValueError("Scan target is invalid")
            record = None
            model, key = ((ObservedInput, "input_id") if name.startswith("test_") else
                          (Finding, "finding_id") if name == "verify_finding" else
                          (Endpoint, "endpoint_id") if "endpoint_id" in arguments else (None, None))
            if model:
                record = db.get(model, arguments[key])
                if record is None or record.scan_id != scan_id:
                    raise ValueError("Record does not belong to this scan")
            if name.startswith("test_"):
                if record.source not in {"query", "html_form"} or record.method.upper() != "GET" or not record.parameter or record.skip_reason:
                    raise ValueError("Input is not a supported observed GET input")
            if name == "verify_finding" and arguments.get("browser_verify"):
                if record.source_type != "HTML_INJECTION_INDICATOR":
                    raise ValueError("Browser verification is only available for HTML injection findings")
                browser_attempts = sum(bool(x.arguments.get("browser_verify")) for x in db.scalars(select(ToolExecution).where(ToolExecution.scan_id == scan_id, ToolExecution.name == "verify_finding")))
                if browser_attempts >= scan.limits.get("browser_attempts", 3):
                    raise ValueError("Browser verification attempt limit reached")
            if name == "tls_analysis":
                index = arguments["origin_index"]
                if index < 0 or index >= len(scan.scope["origins"]) or not scan.scope["origins"][index].startswith("https://"):
                    raise ValueError("TLS requires a configured authorized HTTPS origin")
            if name == "http_analysis" and record and record.method != "GET":
                raise ValueError("HTTP analysis requires a GET endpoint")
            url = (scan.scope["origins"][arguments["origin_index"]] + "/") if name == "tls_analysis" else (record.url if record is not None and hasattr(record, "url") else target.canonical_url)
            if origin(url) not in scan.scope["origins"]:
                raise ScopeViolation("Tool URL is outside the immutable scan scope")
            return scan, target, record, url

    def execute(self, scan_id, name, arguments, action_id=None, policy=None):
        started = datetime.now(timezone.utc)
        scan, target, record, url = self._load(scan_id, name, arguments)
        if policy is None:
            policy = RequestPolicy(scan.scope["origins"], scan.limits["requests"], scan.limits["requests_per_second"])
            policy.used = scan.state.get("requests_used", 0)
        if frozenset(policy.allowed_origins) != frozenset(scan.scope["origins"]):
            raise ScopeViolation("Request policy differs from scan authorization")
        try:
            with use_policy(policy):
                if name == "nmap_scan":
                    parsed = urlsplit(target.canonical_url)
                    result = scan_target(parsed.hostname, parsed.port)
                elif name == "http_analysis":
                    result = analyze_http(url)
                elif name == "tls_analysis":
                    result = analyze_tls(url, ca_file=self.settings.tls_ca_file)
                elif name == "endpoint_discovery":
                    result = discover_endpoints(url, max_pages=scan.limits["discovery_pages"])
                elif name == "route_verification":
                    result = verify_route_candidates(target.canonical_url, scan.state.get("route_candidates", []), max_checks=scan.limits["route_checks"])
                elif name == "parameter_discovery":
                    with self.session_factory() as db:
                        endpoints = [{"url": x.url, "method": x.method, "status_code": x.status_code} for x in db.scalars(select(Endpoint).where(Endpoint.scan_id == scan_id))]
                    result = discover_parameters(target.canonical_url, endpoints, scan.state.get("route_candidates", []), scan.state.get("js_parameter_candidates", []))
                elif name == "test_reflected_xss":
                    result = test_reflected_xss(url, record.parameter)
                elif name == "test_sql_injection":
                    result = test_sql_injection(url, record.parameter)
                else:
                    finding_data = {"type": record.source_type, "name": record.name, "url": record.url, "endpoint": record.url, "parameter": record.parameter, "evidence": None, "status": record.status}
                    if record.source_type == "COOKIE_SECURITY":
                        with self.session_factory() as db:
                            evidence = db.get(Evidence, record.evidence_ids[0]) if record.evidence_ids else None
                            if evidence:
                                originals = evidence.content.get("result", {}).get("findings", [])
                                original = next((item for item in originals if item.get("type") == record.source_type and item.get("name") == record.name), None)
                                finding_data["evidence"] = original.get("evidence") if original else None
                    result = verify_finding(target.canonical_url, finding_data, browser_verify=arguments.get("browser_verify", False))
        except (ScopeViolation, BudgetExceeded) as exc:
            result = {"status": "blocked", "error": str(exc), "findings": []}
        except Exception as exc:
            result = {"status": "error", "error": f"{type(exc).__name__}: {exc}", "findings": []}
        ended = datetime.now(timezone.utc)
        redactions = []
        safe_result = _sanitize(result, redactions)
        status = normalize_status(safe_result)
        with self.session_factory.begin() as db:
            saved_scan = db.get(Scan, scan_id)
            state = dict(saved_scan.state or {})
            state["requests_used"] = policy.used
            state["completed_work"] = [*(state.get("completed_work") or []), {"tool": name, "arguments": arguments, "status": status}][-scan.limits.get("decisions", 60):]
            if safe_result.get("error"):
                state["errors"] = [*(state.get("errors") or []), {"tool": name, "error": str(safe_result["error"])[:300]}][-30:]
            if name == "nmap_scan":
                state["services"] = safe_result.get("hosts", [])
            if name == "verify_finding":
                state["verification_attempts"] = state.get("verification_attempts", 0) + 1
            if name == "endpoint_discovery" and status in {"success", "partial"}:
                state["route_candidates"] = safe_result.get("route_candidates", [])
                state["js_parameter_candidates"] = safe_result.get("js_parameter_candidates", [])
            saved_scan.state = state
            saved_scan.state_version += 1
            execution = ToolExecution(scan_id=scan_id, action_id=action_id, name=name, arguments=arguments, started_at=started, ended_at=ended, duration_ms=int((ended-started).total_seconds()*1000), status=status, original_status=safe_result.get("status"), raw_result=safe_result, error=safe_result.get("error"))
            db.add(execution)
            db.flush()
            evidence = Evidence(scan_id=scan_id, tool_execution_id=execution.id, source_tool=name, content={"result": safe_result}, redactions=redactions)
            db.add(evidence)
            db.flush()
            execution.evidence_ids = [evidence.id]
            if name == "verify_finding":
                finding = db.get(Finding, arguments["finding_id"])
                apply_verification(db, saved_scan, finding, safe_result, evidence.id)
            if name == "endpoint_discovery":
                for item in safe_result.get("endpoints", []):
                    if item.get("url") and _in_scope(item["url"], saved_scan.scope["origins"]):
                        db.add(Endpoint(scan_id=scan_id, url=item["url"], method=item.get("method", "GET"), source="crawler", status_code=item.get("status_code"), details=item))
            if name == "route_verification":
                for item in safe_result.get("results", []):
                    if item.get("url") and _in_scope(item["url"], saved_scan.scope["origins"]):
                        db.add(Endpoint(scan_id=scan_id, url=item["url"], method="GET", source="route_check", status_code=item.get("status_code"), details=item))
            if name == "parameter_discovery":
                selected, skipped = select_supported_inputs(target.canonical_url, safe_result.get("parameters", []), saved_scan.limits["inputs"])
                saved_scan.state = {**saved_scan.state, "skipped_work": skipped}
                selected_keys = {(x["url"], x["parameter"], x.get("source"), x.get("method", "GET")) for x in selected}
                skip_reasons = {(x["url"], x["parameter"]): x["reason"] for x in skipped}
                for item in safe_result.get("parameters", []):
                    item_url = item.get("url")
                    if item_url and _in_scope(item_url, saved_scan.scope["origins"]):
                        key = (item_url, item.get("parameter"), item.get("source"), item.get("method", "GET"))
                        db.add(ObservedInput(scan_id=scan_id, url=item_url, parameter=item.get("parameter", ""), method=item.get("method", "GET"), source=item.get("source", "unknown"), skip_reason=None if key in selected_keys else skip_reasons.get((item_url, item.get("parameter")), "Unsupported input source or method"), details=item))
            for item in safe_result.get("findings", []):
                finding_url = _finding_url(url, item)
                if not _in_scope(finding_url, saved_scan.scope["origins"]):
                    continue
                fp = _fingerprint(item, finding_url)
                if db.scalar(select(Finding.id).where(Finding.scan_id == scan_id, Finding.fingerprint == fp)):
                    continue
                severity = str(item.get("severity", "INFO")).upper().replace("INFORMATIONAL", "INFO")
                if severity not in {"CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"}:
                    severity = "INFO"
                finding_status = item.get("status", "potential")
                if finding_status not in {"potential", "informational", "needs_review"}:
                    finding_status = "needs_review"
                db.add(Finding(scan_id=scan_id, fingerprint=fp, source_id=item.get("finding_id"), source_type=item.get("type", "UNKNOWN"), name=item.get("name", "Unnamed finding"), source_severity=severity, effective_severity=severity, confidence=max(0.0, min(1.0, float(item.get("confidence", 0)))), url=finding_url, method="GET", parameter=item.get("parameter"), description=item.get("description", ""), recommendation=item.get("recommendation", ""), status=finding_status, review_required=finding_status != "informational", evidence_ids=[evidence.id]))
            db.flush()
            refresh_scan_score(db, saved_scan)
            return {"execution_id": execution.id, "status": status, "original_status": execution.original_status, "result": safe_result, "evidence_ids": [evidence.id], "requests_used": policy.used}
