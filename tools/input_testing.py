"""Bounded testing of inputs tied to observed URLs or HTML forms."""

from tools.scope import same_origin

from tools.sqli_detector import test_sql_injection
from tools.xss_detector import test_reflected_xss


def run_discovered_tests(target, parameters, max_inputs=10):
    selected, skipped = select_supported_inputs(target, parameters, max_inputs)
    output = {"selected_inputs": selected, "skipped_inputs": skipped}
    for key, tool in (("sqli_analysis", test_sql_injection), ("xss_analysis", test_reflected_xss)):
        results = [tool(item["url"], item["parameter"]) for item in selected]
        successful = sum(item.get("status") == "success" for item in results)
        status = (
            "skipped" if not results else
            "success" if successful == len(results) else
            "error" if not successful else "partial"
        )
        output[key] = {
            "status": status,
            "inputs_attempted": len(results),
            "results": results,
            "findings": [finding for item in results for finding in item.get("findings", [])],
        }
        if not results:
            output[key]["reason"] = "No supported endpoint-parameter pairs were discovered."
    return output


def select_supported_inputs(target, parameters, max_inputs=10):
    """Select observed GET inputs without dispatching detectors."""
    if not isinstance(max_inputs, int) or max_inputs < 1:
        raise ValueError("max_inputs must be a positive integer")
    selected, skipped, seen = [], [], set()
    for candidate in parameters:
        url = candidate.get("url", "")
        name = candidate.get("parameter", "")
        reason = None
        if candidate.get("source") not in ("query", "html_form"):
            reason = "Candidate is not tied to an observed query or HTML form."
        elif candidate.get("method", "GET").upper() != "GET":
            reason = "Only GET inputs are supported by the current detectors."
        elif not same_origin(target, url):
            reason = "Input is outside the target origin."
        elif not name:
            reason = "Parameter name is missing."
        elif (url, name) in seen:
            reason = "Duplicate endpoint and parameter."
        elif len(selected) >= max_inputs:
            reason = "Input test limit reached."
        if reason:
            skipped.append({"url": url, "parameter": name, "reason": reason})
            continue
        seen.add((url, name))
        selected.append(candidate)

    return selected, skipped
