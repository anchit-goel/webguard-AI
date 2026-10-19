"""Recheck existing findings without upgrading unproven input findings to confirmed."""

from urllib.parse import urljoin, urlparse

from tools.http_analyzer import analyze_http
from tools.scope import is_local_url, same_origin
from tools.sqli_detector import test_sql_injection
from tools.xss_detector import test_reflected_xss
from tools.browser_verifier import supervised_verify_xss


def _finding_url(target, finding):
    endpoint = finding.get("url") or finding.get("endpoint") or target
    url = urljoin(target.rstrip("/") + "/", endpoint)
    if not urlparse(url).query and urlparse(target).path == urlparse(url).path:
        url = urlparse(url)._replace(query=urlparse(target).query).geturl()
    return url if same_origin(target, url) else None


def _matching(result, finding, url):
    expected_path = urlparse(url).path or "/"
    for item in result.get("findings", []):
        item_url = urljoin(url, item.get("endpoint") or "")
        if item.get("type") != finding.get("type") or item.get("name") != finding.get("name"):
            continue
        if item.get("parameter") != finding.get("parameter"):
            continue
        if (urlparse(item_url).path or "/") != expected_path:
            continue
        if finding.get("type") == "COOKIE_SECURITY" and item.get("evidence") != finding.get("evidence"):
            continue
        return True
    return False


def _failure(result):
    if result.get("status") not in {"success", "completed"}:
        return {"status": result.get("status", "error"), "verification_status": "not_run", "final_finding_status": None,
                "reason": "The repeat check did not complete; the original finding is unchanged.", "verification_evidence": result}
    return None


def verify_finding(target, finding, browser_verify=False):
    """Return repeatability evidence for one finding from an authorized local scan.

    A browser marker may confirm XSS; SQL reproduction remains potential.
    The caller persists and applies any status transition after review.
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
        if failed := _failure(result):
            return failed
        reproduced = _matching(result, finding, url)
        return {
            "status": "success", "verification_status": "reproduced" if reproduced else "not_reproduced",
            "final_finding_status": "potential", "reason": "SQL indicators require manual review; reproduction alone is not confirmation.",
            "verification_evidence": result,
        }
    if finding_type == "HTML_INJECTION_INDICATOR" and parameter:
        result = test_reflected_xss(url, parameter)
        if failed := _failure(result):
            return failed
        reproduced = _matching(result, finding, url)
        if reproduced and browser_verify:
            browser_result = supervised_verify_xss(url, parameter)
            if browser_result.get("status") != "success":
                return {"status": browser_result.get("status", "error"), "verification_status": "not_run",
                        "final_finding_status": None, "reason": "Browser check did not complete; the original finding is unchanged.",
                        "verification_evidence": {"detector": result, "browser": browser_result}}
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
        if failed := _failure(result):
            return failed
        reproduced = _matching(result, finding, url)
        return {
            "status": "success", "verification_status": "reproduced" if reproduced else "not_reproduced",
            "final_finding_status": "confirmed" if reproduced else finding.get("status", "potential"),
            "reason": "The configuration check was repeated against the same response.",
            "verification_evidence": result,
        }
    return {"status": "unsupported", "verification_status": "not_run", "error": f"No verifier is available for {finding_type or 'this finding type'}."}
