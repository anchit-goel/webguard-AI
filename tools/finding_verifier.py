"""Recheck existing findings without upgrading unproven input findings to confirmed."""

from urllib.parse import urljoin, urlparse

from tools.http_analyzer import analyze_http
from tools.scope import is_local_url, same_origin
from tools.sqli_detector import test_sql_injection
from tools.xss_detector import test_reflected_xss
from tools.browser_verifier import verify_xss_in_browser


def _finding_url(target, finding):
    endpoint = finding.get("endpoint") or target
    url = urljoin(target.rstrip("/") + "/", endpoint)
    return url if same_origin(target, url) else None


def verify_finding(target, finding, browser_verify=False):
    """Return repeatability evidence for one finding from an authorized local scan.

    Input-related evidence is never changed to confirmed here: reproduction is
    useful evidence, but it does not prove exploitable XSS or SQL injection.
    """
    if not is_local_url(target) or not isinstance(finding, dict):
        return {"status": "error", "verification_status": "not_run", "error": "Target and finding must be valid local scan data."}
    finding_type = finding.get("type")
    url = _finding_url(target, finding)
    if not url:
        return {"status": "error", "verification_status": "not_run", "error": "Finding endpoint is outside the assessment origin."}
    parameter = finding.get("parameter")
    if finding_type == "SQL_INJECTION_INDICATOR" and parameter:
        result = test_sql_injection(url, parameter)
        reproduced = bool(result.get("findings"))
        return {
            "status": "success", "verification_status": "reproduced" if reproduced else "not_reproduced",
            "final_finding_status": "potential", "reason": "SQL indicators require manual review; reproduction alone is not confirmation.",
            "verification_evidence": result,
        }
    if finding_type == "HTML_INJECTION_INDICATOR" and parameter:
        result = test_reflected_xss(url, parameter)
        reproduced = bool(result.get("findings"))
        if reproduced and browser_verify:
            browser_result = verify_xss_in_browser(url, parameter)
            confirmed = browser_result.get("verification_status") == "confirmed"
            return {
                "status": browser_result.get("status", "error"),
                "verification_status": browser_result.get("verification_status", "not_run"),
                "final_finding_status": "confirmed" if confirmed else "potential",
                "reason": (
                    "A harmless marker executed in the local browser context."
                    if confirmed else "HTML injection was reproduced, but browser verification did not confirm execution."
                ),
                "verification_evidence": {"detector": result, "browser": browser_result},
            }
        return {
            "status": "success", "verification_status": "reproduced" if reproduced else "not_reproduced",
            "final_finding_status": "potential", "reason": "HTML injection requires browser-based XSS verification before confirmation.",
            "verification_evidence": result,
        }
    if finding_type in {"MISSING_SECURITY_HEADER", "COOKIE_SECURITY"}:
        result = analyze_http(url)
        if finding_type == "MISSING_SECURITY_HEADER":
            reproduced = any(item.get("type") == finding_type and item.get("name") == finding.get("name") for item in result.get("findings", []))
        else:
            reproduced = any(item.get("type") == finding_type and item.get("name") == finding.get("name") for item in result.get("findings", []))
        return {
            "status": "success", "verification_status": "reproduced" if reproduced else "not_reproduced",
            "final_finding_status": "confirmed" if reproduced else "false_positive",
            "reason": "The configuration check was repeated against the same response.",
            "verification_evidence": result,
        }
    return {"status": "unsupported", "verification_status": "not_run", "error": f"No verifier is available for {finding_type or 'this finding type'}."}
