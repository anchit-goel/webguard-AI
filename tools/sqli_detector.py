
import json
import requests
from urllib.parse import urlparse, parse_qsl, urlencode, urlunparse

from tools.scope import paced_request


def test_sql_injection(target, parameter):
    result = {
        "status": "success",
        "target": target,
        "parameter": parameter,
        "tested": False,
        "findings": [],
        "observations": [],
        "error": None
    }

    parsed = urlparse(target)
    hostname = (parsed.hostname or "").lower()

    # Restrict testing to the local demo application.
    if parsed.scheme not in ("http", "https"):
        result["status"] = "error"
        result["error"] = "Target must use HTTP or HTTPS."
        return result

    if hostname not in ("127.0.0.1", "localhost", "::1"):
        result["status"] = "error"
        result["error"] = "Only localhost targets are allowed."
        return result

    # Replace the tested query parameter rather than sending duplicate values.
    other_query = [(key, value) for key, value in parse_qsl(parsed.query, keep_blank_values=True)
                   if key != parameter]
    request_target = urlunparse(parsed._replace(query=urlencode(other_query), fragment=""))

    # Harmless baseline and quote-containing comparison input.
    baseline_value = "webguardtest"
    probe_value = "webguardtest'"

    database_errors = [
        "sql syntax",
        "sqlite error",
        "sqlite_error",
        "sqlite_exception",
        "mysql syntax",
        "mysql_fetch",
        "postgresql error",
        "pg_query",
        "ora-",
        "sqlstate",
        "sequelize database error"
    ]
    
    try:
        session = requests.Session()
        headers = {
            "User-Agent": "WebGuardAI-Authorized-Test/1.0"
        }

        baseline = paced_request(
            session.get,
            request_target,
            params={parameter: baseline_value},
            headers=headers,
            timeout=10,
            allow_redirects=False
        )

        probe = paced_request(
            session.get,
            request_target,
            params={parameter: probe_value},
            headers=headers,
            timeout=10,
            allow_redirects=False
        )

        result["tested"] = True
        result["baseline"] = {
            "status_code": baseline.status_code,
            "content_type": baseline.headers.get("Content-Type"),
            "response_size": len(baseline.content)
        }

        result["probe"] = {
            "status_code": probe.status_code,
            "content_type": probe.headers.get("Content-Type"),
            "response_size": len(probe.content)
        }
        
        if probe.status_code >= 500:
            result["observations"].append({
                "name": "server_error_response",
                "status": "needs_review",
                "content_type": probe.headers.get("Content-Type"),
                "response_preview": probe.text[:200],
                "description": (
                    "A server error occurred. Review this preview and "
                    "application logs before attributing the cause."
                )
            })
        
        body_lower = probe.text.lower()
        baseline_lower = baseline.text.lower()

        matched_errors = [
            indicator for indicator in database_errors
            if indicator in body_lower
            and indicator not in baseline_lower
        ]

        result["observations"].append({
            "name": "response_comparison",
            "status": (
                "different"
                if (
                    baseline.status_code != probe.status_code
                    or baseline.text != probe.text
                )
                else "similar"
            ),
            "description": (
                "A response difference is an indicator for review, "
                "not proof of SQL injection."
            )
        })

        result["observations"].append({
            "name": "database_error_indicators",
            "matched": matched_errors
        })

        if matched_errors:
            result["findings"].append({
                "type": "SQL_INJECTION_INDICATOR",
                "name": "Possible database error disclosure",
                "severity": "MEDIUM",
                "confidence": 0.6,
                "endpoint": parsed.path or "/",
                "parameter": parameter,
                "evidence": {
                    "matched_indicators": matched_errors,
                    "probe_status": probe.status_code
                },
                "description": (
                    "The probe response contains text resembling a "
                    "database error. This may be an error-disclosure "
                    "issue and requires manual verification."
                ),
                "recommendation": (
                    "Review server-side input handling and parameterized "
                    "database queries. Verify the behavior in the "
                    "authorized test environment."
                ),
                "status": "potential"
            })

        elif probe.status_code >= 500 and baseline.status_code < 500:
            result["findings"].append({
                "type": "SQL_INJECTION_INDICATOR",
                "name": "Server error after quote-containing input",
                "severity": "LOW",
                "confidence": 0.3,
                "endpoint": parsed.path or "/",
                "parameter": parameter,
                "evidence": {
                    "baseline_status": baseline.status_code,
                    "probe_status": probe.status_code
                },
                "description": (
                    "The quote-containing input produced a server error. "
                    "This does not establish SQL injection; other causes "
                    "are possible."
                ),
                "recommendation": (
                    "Review application logs and input validation. "
                    "Check whether database errors are handled safely."
                ),
                "status": "potential"
            })

    except requests.RequestException as error:
        result["status"] = "error"
        result["error"] = str(error)

    return result


if __name__ == "__main__":
    result = test_sql_injection(
        "http://127.0.0.1:3000/rest/products/search",
        "q"
    )

    print(json.dumps(result, indent=4))
