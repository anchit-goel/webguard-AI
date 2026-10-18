
import json
import requests
from urllib.parse import urlparse

from tools.scope import paced_request, require_local_url


def analyze_cookies(response):
    cookie_checks = []
    findings = []

    raw_headers = getattr(response.raw, "headers", None)

    if raw_headers and hasattr(raw_headers, "getlist"):
        set_cookie_headers = raw_headers.getlist("Set-Cookie")
    else:
        set_cookie_headers = []

    is_https = urlparse(response.url).scheme == "https"

    for header in set_cookie_headers:
        parts = header.split(";")
        cookie_name = parts[0].split("=", 1)[0].strip()
        attributes = {}

        for part in parts[1:]:
            item = part.strip().split("=", 1)
            name = item[0].lower()
            value = item[1].strip() if len(item) > 1 else True
            attributes[name] = value

        missing = []

        if is_https and "secure" not in attributes:
            missing.append("Secure")

        if "httponly" not in attributes:
            missing.append("HttpOnly")

        if "samesite" not in attributes:
            missing.append("SameSite")

        cookie_checks.append({
            "name": cookie_name,
            "secure": "secure" in attributes,
            "httponly": "httponly" in attributes,
            "samesite": attributes.get("samesite"),
            "missing_attributes": missing
        })

        if missing:
            findings.append({
                "type": "COOKIE_SECURITY",
                "name": cookie_name,
                "severity": "MEDIUM",
                "confidence": 0.95,
                "endpoint": response.url,
                "evidence": "Missing attributes: " + ", ".join(missing),
                "description": (
                    "The cookie is missing one or more recommended "
                    "security attributes."
                ),
                "recommendation": (
                    "Review the cookie's purpose and configure "
                    "appropriate Secure, HttpOnly and SameSite attributes."
                ),
                "status": "potential"
            })

    return cookie_checks, findings


def analyze_http(target):
    if not target.startswith(("http://", "https://")):
        target = "http://" + target

    try:
        require_local_url(target)
    except ValueError as error:
        return {"status": "error", "target": target, "error": str(error), "findings": []}

    result = {
        "status": "success",
        "target": target,
        "final_url": None,
        "status_code": None,
        "checks": {},
        "cookies": [],
        "findings": [],
        "error": None
    }

    try:
        response = paced_request(
            requests.get,
            target,
            timeout=10,
            allow_redirects=False
        )

        result["final_url"] = response.url
        result["status_code"] = response.status_code
        headers = response.headers

        cookie_checks, cookie_findings = analyze_cookies(response)
        result["cookies"] = cookie_checks
        result["findings"].extend(cookie_findings)

        header_rules = {
            "Content-Security-Policy": {
                "severity": "MEDIUM",
                "recommendation": (
                    "Configure a Content Security Policy suitable "
                    "for the application."
                )
            },
            "X-Frame-Options": {
                "severity": "MEDIUM",
                "recommendation": (
                    "Configure DENY or SAMEORIGIN where appropriate, "
                    "or use a suitable CSP frame-ancestors policy."
                )
            },
            "X-Content-Type-Options": {
                "severity": "LOW",
                "recommendation": "Set X-Content-Type-Options to nosniff."
            },
            "Referrer-Policy": {
                "severity": "LOW",
                "recommendation": (
                    "Configure an appropriate Referrer-Policy."
                )
            }
        }

        for name, rule in header_rules.items():
            value = headers.get(name)

            result["checks"][name] = {
                "status": "present" if value else "missing",
                "value": value
            }

            if not value:
                result["findings"].append({
                    "type": "MISSING_SECURITY_HEADER",
                    "name": name,
                    "severity": rule["severity"],
                    "confidence": 0.95,
                    "endpoint": response.url,
                    "evidence": f"{name} header is missing",
                    "description": (
                        f"The inspected response does not include {name}."
                    ),
                    "recommendation": rule["recommendation"],
                    "status": "potential"
                })

        final_is_https = urlparse(response.url).scheme == "https"

        result["checks"]["HTTPS"] = {
            "status": "enabled" if final_is_https else "not_used",
            "final_url": response.url
        }

        hsts = headers.get("Strict-Transport-Security")

        if final_is_https:
            result["checks"]["Strict-Transport-Security"] = {
                "status": "present" if hsts else "missing",
                "value": hsts
            }

            if not hsts:
                result["findings"].append({
                    "type": "MISSING_SECURITY_HEADER",
                    "name": "Strict-Transport-Security",
                    "severity": "LOW",
                    "confidence": 0.95,
                    "endpoint": response.url,
                    "evidence": (
                        "HSTS header is missing from the HTTPS response."
                    ),
                    "description": (
                        "The inspected HTTPS response does not advertise HSTS."
                    ),
                    "recommendation": (
                        "Consider enabling HSTS after verifying the "
                        "HTTPS deployment and subdomain requirements."
                    ),
                    "status": "potential"
                })
        else:
            result["checks"]["Strict-Transport-Security"] = {
                "status": "not_applicable_to_http_response",
                "value": None
            }

        # Server header disclosure indicator
        server = headers.get("Server")

        result["checks"]["Server"] = {
            "status": "present" if server else "not_present",
            "value": server
        }

        if server and any(char.isdigit() for char in server):
            result["findings"].append({
                "type": "SERVER_HEADER_DISCLOSURE",
                "name": "Possible server version disclosure",
                "severity": "LOW",
                "confidence": 0.65,
                "endpoint": response.url,
                "evidence": "Server: " + server,
                "description": (
                    "The Server header contains digits that may indicate "
                    "version information. This requires manual review."
                ),
                "recommendation": (
                    "Review whether server product and version details "
                    "need to be exposed."
                ),
                "status": "potential"
            })

        # CORS response-header inspection
        acao = headers.get("Access-Control-Allow-Origin")
        acac = headers.get("Access-Control-Allow-Credentials")

        result["checks"]["CORS"] = {
            "status": "present" if acao else "not_present_on_response",
            "access_control_allow_origin": acao,
            "access_control_allow_credentials": acac
        }

        if acao == "*" and acac and acac.lower() == "true":
            result["findings"].append({
                "type": "CORS_MISCONFIGURATION_INDICATOR",
                "name": "Review wildcard CORS configuration",
                "severity": "MEDIUM",
                "confidence": 0.7,
                "endpoint": response.url,
                "evidence": (
                    "Access-Control-Allow-Origin is '*' and "
                    "Access-Control-Allow-Credentials is 'true'."
                ),
                "description": (
                    "The response contains a CORS configuration indicator "
                    "that needs further review. Browsers reject wildcard "
                    "origins for credentialed CORS requests."
                ),
                "recommendation": (
                    "Review allowed origins and credential requirements. "
                    "Test actual browser behavior before confirming a finding."
                ),
                "status": "potential"
            })

        # Inspect the response to an OPTIONS request
        try:
            options_response = paced_request(
                requests.options,
                response.url,
                timeout=5,
                allow_redirects=False
            )

            result["checks"]["HTTP methods"] = {
                "status": "checked",
                "options_status": options_response.status_code,
                "allow_header": options_response.headers.get("Allow"),
                "access_control_allow_methods": (
                    options_response.headers.get(
                        "Access-Control-Allow-Methods"
                    )
                )
            }

        except requests.RequestException as error:
            result["checks"]["HTTP methods"] = {
                "status": "check_failed",
                "error": str(error)
            }

    except requests.RequestException as error:
        result["status"] = "error"
        result["error"] = str(error)

    return result


if __name__ == "__main__":
    result = analyze_http("http://127.0.0.1:3000")
    print(json.dumps(result, indent=4))
