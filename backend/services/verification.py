"""Evidence-based finding status transitions, independent of model assertions."""

from sqlalchemy import func, select

from backend.models import Finding, Verification


def apply_verification(db, scan, finding, result, evidence_id):
    previous = finding.status
    tool_status = result.get("status", "error")
    outcome = result.get("verification_status", "not_run")
    if outcome not in {"reproduced", "not_reproduced", "confirmed", "not_run"}:
        outcome = "not_run"
    applied = previous
    classification = finding.verified_classification
    severity = finding.effective_severity
    reason = "The check did not establish a status change; manual review remains required."
    if tool_status == "success":
        if outcome == "confirmed" and finding.source_type == "HTML_INJECTION_INDICATOR":
            browser = result.get("verification_evidence", {}).get("browser", {})
            if browser.get("marker_executed") is True and browser.get("status") == "success":
                applied = "confirmed"
                classification = "REFLECTED_XSS"
                severity = "HIGH"
                reason = "A scoped browser check executed the harmless marker (policy v1)."
        elif outcome == "reproduced" and finding.source_type in {"MISSING_SECURITY_HEADER", "COOKIE_SECURITY"}:
            applied = "confirmed"
            reason = "A comparable response reproduced the exact configuration issue."
        elif outcome == "reproduced" and finding.source_type == "SQL_INJECTION_INDICATOR":
            reason = "SQL error indicator reproduced; it remains potential pending manual review."
        elif outcome == "reproduced" and finding.source_type == "HTML_INJECTION_INDICATOR":
            reason = "HTML injection reproduced without confirmed browser execution."
        elif outcome == "not_reproduced":
            reason = "A successful comparable check did not reproduce the finding; review is required."
    if previous == "confirmed" and applied != "confirmed":
        applied = "confirmed"
        classification = finding.verified_classification
        severity = finding.effective_severity
        reason = "Prior confirmation is retained; this attempt did not disprove it."
    finding.status = applied
    finding.verified_classification = classification
    finding.effective_severity = severity
    finding.review_required = applied != "confirmed"
    attempt = (db.scalar(select(func.max(Verification.attempt)).where(Verification.finding_id == finding.id)) or 0) + 1
    verification = Verification(scan_id=scan.id, finding_id=finding.id, attempt=attempt, tool_status=tool_status, outcome=outcome,
                                evidence_ids=[evidence_id], previous_status=previous, proposed_status=result.get("final_finding_status"),
                                applied_status=applied, decision_reason=reason)
    db.add(verification)
    scan.state_version += 1
    return verification
