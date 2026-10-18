
import json
import hashlib
from urllib.parse import urlparse

from tools.http_analyzer import analyze_http
from tools.nmap_scanner import scan_target
from tools.input_testing import run_discovered_tests
from tools.tls_analyzer import analyze_tls
from tools.parameter_discovery import discover_parameters
from tools.endpoint_discovery import (
    discover_endpoints,
    verify_route_candidates,
    is_local_target,
)


def normalize_findings(findings):
    normalized = []

    for finding in findings:
        item = {
            "type": finding.get("type", "UNKNOWN"),
            "name": finding.get("name", "Unnamed finding"),
            "severity": finding.get("severity", "INFO").upper(),
            "confidence": finding.get("confidence", 0.0),
            "endpoint": finding.get("endpoint", ""),
            "parameter": finding.get("parameter"),
            "evidence": finding.get("evidence", ""),
            "description": finding.get("description", ""),
            "recommendation": finding.get("recommendation", ""),
            "status": finding.get("status", "potential")
        }

        identity = "|".join([
            str(item["type"]),
            str(item["endpoint"]),
            str(item["parameter"]),
            str(item["name"])
        ])

        item["finding_id"] = hashlib.sha256(
            identity.encode("utf-8")
        ).hexdigest()[:12]

        normalized.append(item)

    return normalized


def run_assessment(target):
    parsed = urlparse(
        target if "://" in target else "http://" + target
    )
    target = parsed.geturl()
    if not is_local_target(target):
        raise ValueError("This assessment runner only permits local HTTP/HTTPS targets.")
    hostname = parsed.hostname or ""

    nmap_target = (
        "127.0.0.1"
        if hostname.lower() == "localhost"
        else hostname
    )

    print("Running Nmap scan...")
    nmap_result = scan_target(nmap_target, port=parsed.port or (443 if parsed.scheme == "https" else 80))

    print("Running HTTP security analysis...")
    http_result = analyze_http(target)

    print("Running TLS analysis...")
    tls_target = target.replace("http://", "https://", 1)
    tls_result = analyze_tls(tls_target)

    print("Discovering endpoints...")
    endpoint_result = discover_endpoints(target)

    route_result = {"status": "skipped", "results": []}

    if endpoint_result.get("status") == "success":
        route_result = verify_route_candidates(
            target,
            endpoint_result.get("route_candidates", []),
            max_checks=20
        )
    
    print("Discovering parameters...")

    parameter_endpoints = list(endpoint_result.get("endpoints", []))

    for route in route_result.get("results", []):
        if route.get("status_code") in (200, 401):
            parameter_endpoints.append({
                "url": route.get("url", ""),
                "method": route.get("method", "GET"),
                "status_code": route.get("status_code")
            })

    print("Parameter endpoints:", len(parameter_endpoints))

    parameter_result = discover_parameters(
        target,
        parameter_endpoints,
        endpoint_result.get("route_candidates", []),
        endpoint_result.get("js_parameter_candidates", [])
    )
    
    print("Testing discovered GET inputs...")
    input_result = run_discovered_tests(target, parameter_result.get("parameters", []))
    print("Selected inputs:", len(input_result["selected_inputs"]))
    sqli_result = input_result["sqli_analysis"]
    xss_result = input_result["xss_analysis"]

    raw_findings = (
        http_result.get("findings", [])
        + sqli_result.get("findings", [])
        + xss_result.get("findings", [])
    )

    if tls_result.get("status") == "not_configured":
        raw_findings.append({
            "type": "HTTPS_NOT_CONFIGURED",
            "name": "HTTPS not available on tested target",
            "severity": "INFO",
            "confidence": 0.95,
            "endpoint": tls_result.get("target", ""),
            "evidence": tls_result.get("error", ""),
            "description": (
                "The HTTPS connection did not complete a TLS handshake. "
                "The tested service may be HTTP-only."
            ),
            "recommendation": (
                "Configure HTTPS if required for the deployment environment."
            ),
            "status": "informational"
        })

    for route in route_result.get("results", []):
        if route.get("classification") == "server_error_investigate":
            raw_findings.append({
                "type": "SERVER_ERROR_REVIEW",
                "name": "Endpoint returned HTTP 500",
                "severity": "INFO",
                "confidence": 0.3,
                "endpoint": route.get("url", ""),
                "evidence": {
                    "status_code": route.get("status_code"),
                    "content_type": route.get("content_type"),
                    "response_size": route.get("response_size")
                },
                "description": (
                    "The endpoint returned a server error during route "
                    "verification. Investigate application logs and "
                    "retest before determining whether a vulnerability exists."
                ),
                "recommendation": (
                    "Review server logs and endpoint handling, then verify "
                    "the cause in the authorized test environment."
                ),
                "status": "needs_review"
            })

    findings = normalize_findings(raw_findings)

    severity_summary = {
        "CRITICAL": 0,
        "HIGH": 0,
        "MEDIUM": 0,
        "LOW": 0,
        "INFO": 0
    }

    status_summary = {}

    for finding in findings:
        severity = finding["severity"]

        if severity not in severity_summary:
            severity_summary[severity] = 0

        severity_summary[severity] += 1

        status = finding["status"]
        status_summary[status] = status_summary.get(status, 0) + 1

    return {
        "target": target,
        "nmap_scan": nmap_result,
        "http_analysis": http_result,
        "tls_analysis": tls_result,
        "endpoint_discovery": endpoint_result,
        "route_verification": route_result,
        "parameter_discovery": parameter_result,
        "input_selection": {
            "selected_inputs": input_result["selected_inputs"],
            "skipped_inputs": input_result["skipped_inputs"],
        },
        "sqli_analysis": sqli_result,
        "xss_analysis": xss_result,
        "summary": {
            "total_findings": len(findings),
            "by_severity": severity_summary,
            "by_status": status_summary
        },
        "total_findings": len(findings),
        "findings": findings
    }


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    parser = argparse.ArgumentParser(description="Assess a local test application.")
    parser.add_argument("--target", default="http://127.0.0.1:3000")
    args = parser.parse_args()
    report = run_assessment(args.target)

    results_dir = Path(__file__).resolve().parent.parent / "results"
    results_dir.mkdir(exist_ok=True)

    output_file = results_dir / "assessment.json"
    output_file.write_text(
        json.dumps(report, indent=4),
        encoding="utf-8"
    )

    print(f"Report saved to: {output_file}")
