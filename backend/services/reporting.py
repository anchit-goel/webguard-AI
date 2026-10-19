"""Reports from persisted facts only; all target and model text is escaped."""

from html import escape
import json
from pathlib import Path
from uuid import uuid4

from sqlalchemy import select

from backend.models import AgentAction, Endpoint, Evidence, Finding, ObservedInput, Report, Scan, Target, ToolExecution, Verification, now
from backend.services.scoring import POLICY_VERSION, score_findings


def _stamp(value):
    return value.isoformat() if value else None


def report_data(db, scan_id):
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise ValueError("Scan not found")
    target = db.get(Target, scan.target_id)
    findings = list(db.scalars(select(Finding).where(Finding.scan_id == scan_id)))
    ordering = score_findings(findings, True)["actionable_finding_ids"] + score_findings(findings, True)["other_finding_ids"]
    findings.sort(key=lambda item: ordering.index(item.id))
    evidence = {x.id: x for x in db.scalars(select(Evidence).where(Evidence.scan_id == scan_id))}
    verifications = list(db.scalars(select(Verification).where(Verification.scan_id == scan_id).order_by(Verification.created_at)))
    endpoints = list(db.scalars(select(Endpoint).where(Endpoint.scan_id == scan_id)))
    inputs = list(db.scalars(select(ObservedInput).where(ObservedInput.scan_id == scan_id)))
    actions = list(db.scalars(select(AgentAction).where(AgentAction.scan_id == scan_id).order_by(AgentAction.sequence)))
    nmap_runs = list(db.scalars(select(ToolExecution).where(ToolExecution.scan_id == scan_id, ToolExecution.name == "nmap_scan")))
    return {
        "schema_version": 1,
        "scan_id": scan.id,
        "state_version": scan.state_version,
        "generated_at": _stamp(now()),
        "target": {"submitted_url": target.submitted_url, "canonical_url": target.canonical_url, "allowed_origins": scan.scope["origins"]},
        "authorization": {"confirmed_at": _stamp(scan.authorized_at), "confirmed_by_user_id": scan.authorized_by},
        "assessment": {"status": scan.status, "stage": scan.stage, "started_at": _stamp(scan.started_at), "finished_at": _stamp(scan.finished_at),
                       "finish_reason": scan.finish_reason, "coverage": scan.coverage, "agent_summary": scan.state.get("agent_summary", ""),
                       "coverage_explanation": scan.state.get("coverage_explanation", "")},
        "risk": {"policy_version": POLICY_VERSION, "security_score": scan.score, "overall_risk": scan.overall_risk, "provisional": scan.provisional,
                 "meaning": "Higher is better; observed findings only. A score of 100 does not prove safety."},
        "endpoints": [{"url": x.url, "method": x.method, "source": x.source, "status_code": x.status_code} for x in endpoints],
        "services": [x.raw_result for x in nmap_runs],
        "inputs": [{"url": x.url, "parameter": x.parameter, "method": x.method, "source": x.source, "skip_reason": x.skip_reason} for x in inputs],
        "findings": [{"id": x.id, "type": x.source_type, "name": x.name, "source_severity": x.source_severity,
                      "effective_severity": x.effective_severity, "confidence": x.confidence, "status": x.status,
                      "verified_classification": x.verified_classification, "url": x.url, "method": x.method,
                      "parameter": x.parameter, "description": x.description, "recommendation": x.recommendation,
                      "evidence": [{"id": evidence[eid].id, "source_tool": evidence[eid].source_tool, "content": evidence[eid].content,
                                    "redactions": evidence[eid].redactions} for eid in dict.fromkeys([*x.evidence_ids, *(eid for v in verifications if v.finding_id == x.id for eid in v.evidence_ids)]) if eid in evidence],
                      "verification_history": [{"attempt": v.attempt, "tool_status": v.tool_status, "outcome": v.outcome,
                                                "previous_status": v.previous_status, "applied_status": v.applied_status,
                                                "reason": v.decision_reason, "evidence_ids": v.evidence_ids} for v in verifications if v.finding_id == x.id]}
                     for x in findings],
        "actions": [{"sequence": x.sequence, "observation": x.observation, "rationale": x.rationale, "tool_name": x.tool_name,
                     "arguments": x.arguments, "outcome": x.outcome, "next_summary": x.next_summary, "execution_mode": x.execution_mode} for x in actions],
    }


def render_html(data):
    esc = lambda value: escape(str(value if value is not None else ""), quote=True)
    j = lambda value: esc(json.dumps(value, indent=2, ensure_ascii=False, default=str))
    findings = []
    for item in data["findings"]:
        verifications = "".join(f"<li>Attempt {esc(v['attempt'])}: {esc(v['outcome'])} / {esc(v['tool_status'])}; {esc(v['previous_status'])} → {esc(v['applied_status'])}. {esc(v['reason'])}</li>" for v in item["verification_history"])
        evidence = "".join(f"<details><summary>Evidence {esc(e['id'])} from {esc(e['source_tool'])}</summary><pre>{j(e['content'])}</pre><p>Redactions: {esc(', '.join(e['redactions']))}</p></details>" for e in item["evidence"])
        findings.append(f"<article><h3>{esc(item['name'])} <small>{esc(item['effective_severity'])} · {esc(item['status'])}</small></h3>"
                        f"<p>Type: {esc(item['type'])}; source severity: {esc(item['source_severity'])}; confidence heuristic: {esc(item['confidence'])}; classification: {esc(item['verified_classification'])}</p>"
                        f"<p>Request: {esc(item['method'])} {esc(item['url'])}; parameter: {esc(item['parameter'])}</p>"
                        f"<p>{esc(item['description'])}</p><p><strong>Recommendation:</strong> {esc(item['recommendation'])}</p>"
                        f"{evidence}<h4>Verification history</h4><ul>{verifications or '<li>Not attempted</li>'}</ul></article>")
    action_rows = "".join(f"<li>#{esc(a['sequence'])}: {esc(a['tool_name'])} — {esc(a['outcome'])}. {esc(a['next_summary'])}</li>" for a in data["actions"])
    return """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>WebGuard AI assessment report</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:960px;margin:2rem auto;padding:0 1rem;color:#17212b}article,section{border:1px solid #d6dde5;border-radius:8px;padding:1rem;margin:1rem 0}pre{white-space:pre-wrap;word-break:break-word;background:#f4f6f8;padding:1rem}small{font-size:.8em}h1,h2,h3{line-height:1.2}</style></head><body>""" + f"""
<h1>WebGuard AI assessment report</h1><p>Generated {esc(data['generated_at'])}; scan {esc(data['scan_id'])}; state version {esc(data['state_version'])}</p>
<section><h2>Executive summary</h2><p>Status: {esc(data['assessment']['status'])}; observed overall risk: {esc(data['risk']['overall_risk'])}; security score: {esc(data['risk']['security_score'])}; provisional: {esc(data['risk']['provisional'])}.</p><p>{esc(data['risk']['meaning'])}</p><p>{esc(data['assessment']['agent_summary'])}</p></section>
<section><h2>Target, scope, and authorization</h2><p>Submitted: {esc(data['target']['submitted_url'])}</p><p>Canonical: {esc(data['target']['canonical_url'])}</p><pre>{j(data['target']['allowed_origins'])}</pre><p>Authorization confirmed {esc(data['authorization']['confirmed_at'])} by user {esc(data['authorization']['confirmed_by_user_id'])}</p></section>
<section><h2>Methodology and coverage</h2><p>Authorized local reconnaissance, HTTP/TLS inspection, bounded discovery, supported GET-input indicators, and finding verification. Checks are evidence indicators, not a guarantee of security.</p><pre>{j(data['assessment']['coverage'])}</pre><p>{esc(data['assessment']['coverage_explanation'])}</p><p>Finish reason: {esc(data['assessment']['finish_reason'])}</p><p>Score policy: {esc(data['risk']['policy_version'])}</p></section>
<section><h2>Reconnaissance and attack surface</h2><h3>Nmap service observations</h3><pre>{j(data['services'])}</pre><h3>Endpoints</h3><pre>{j(data['endpoints'])}</pre><h3>Observed inputs and skips</h3><pre>{j(data['inputs'])}</pre></section>
<section><h2>Findings and recommendations</h2>{''.join(findings) or '<p>No findings were recorded in the completed checks.</p>'}</section>
<section><h2>Agent decision summary</h2><ol>{action_rows}</ol></section>
<section><h2>Conclusion and limitations</h2><p>Observed risk: {esc(data['risk']['overall_risk'])}; score: {esc(data['risk']['security_score'])}. SQL error indicators remain potential pending manual review. Partial or failed coverage is not a clean result.</p><pre>{j(data['assessment']['coverage'].get('limitations', []))}</pre></section>
</body></html>"""


def generate_report(factory, settings, scan_id):
    with factory() as db:
        scan = db.get(Scan, scan_id)
        if scan is None or scan.status not in {"completed", "partial", "failed", "cancelled"}:
            raise ValueError("Reports require a terminal scan")
        existing = db.scalar(select(Report).where(Report.scan_id == scan_id, Report.state_version == scan.state_version, Report.format == "html").limit(1))
        if existing:
            return existing.id
        data = report_data(db, scan_id)
    report_id = str(uuid4())
    directory = settings.report_dir.resolve()
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{report_id}.html"
    temporary = directory / f"{report_id}.tmp"
    temporary.write_text(render_html(data), encoding="utf-8")
    temporary.replace(path)
    try:
        with factory.begin() as db:
            scan = db.get(Scan, scan_id)
            if scan.state_version != data["state_version"]:
                raise RuntimeError("Scan changed during report generation; retry")
            db.add(Report(id=report_id, scan_id=scan_id, state_version=data["state_version"], format="html", artifact_id=path.name,
                          summary={"security_score": data["risk"]["security_score"], "overall_risk": data["risk"]["overall_risk"], "finding_count": len(data["findings"])}))
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return report_id


def report_path(settings, report):
    directory = settings.report_dir.resolve()
    path = (directory / report.artifact_id).resolve()
    if path.parent != directory or path.suffix != ".html":
        raise ValueError("Invalid report artifact")
    return path
