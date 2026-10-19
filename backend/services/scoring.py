"""Versioned academic risk heuristic; higher security score is better."""

from sqlalchemy import select

from backend.models import Finding, ToolExecution


POLICY_VERSION = "v1"
WEIGHTS = {"CRITICAL": 10, "HIGH": 7, "MEDIUM": 4, "LOW": 1, "INFO": 0}
MULTIPLIERS = {"confirmed": 1, "potential": 0.5, "needs_review": 0.25, "informational": 0, "false_positive": 0}
STATUS_ORDER = {"confirmed": 0, "potential": 1, "needs_review": 2, "informational": 3, "false_positive": 4}


def score_findings(findings, checks_succeeded, provisional=False, limitations=None):
    distinct = {}
    for item in findings:
        current = distinct.get(item.fingerprint)
        strength = lambda row: (WEIGHTS.get(row.effective_severity, 0), MULTIPLIERS.get(row.status, 0), row.confidence, row.id)
        if current is None or strength(item) > strength(current):
            distinct[item.fingerprint] = item
    ordered = sorted(distinct.values(), key=lambda x: (-WEIGHTS.get(x.effective_severity, 0), STATUS_ORDER.get(x.status, 9), -x.confidence, x.fingerprint))
    actionable = [x for x in ordered if MULTIPLIERS.get(x.status, 0) > 0 and WEIGHTS.get(x.effective_severity, 0) > 0]
    points = sum(WEIGHTS[x.effective_severity] * MULTIPLIERS[x.status] for x in actionable)
    score = round(max(0, 100 - 3 * points), 1) if checks_succeeded else None
    risk = actionable[0].effective_severity if actionable else "NONE"
    if not checks_succeeded:
        risk = "UNKNOWN"
    return {"policy_version": POLICY_VERSION, "risk_points": points, "security_score": score, "overall_risk": risk,
            "provisional": bool(provisional), "limitations": list(limitations or []),
            "actionable_finding_ids": [x.id for x in actionable], "other_finding_ids": [x.id for x in ordered if x not in actionable]}


def refresh_scan_score(db, scan):
    findings = list(db.scalars(select(Finding).where(Finding.scan_id == scan.id)))
    checks_succeeded = bool(db.scalar(select(ToolExecution.id).where(ToolExecution.scan_id == scan.id,
                           ToolExecution.name.in_(["http_analysis", "tls_analysis", "test_reflected_xss", "test_sql_injection"]),
                           ToolExecution.status.in_(["success", "partial"])).limit(1)))
    result = score_findings(findings, checks_succeeded, scan.status != "completed", scan.coverage.get("limitations", []))
    scan.score = result["security_score"]
    scan.overall_risk = result["overall_risk"]
    scan.provisional = result["provisional"]
    return result
