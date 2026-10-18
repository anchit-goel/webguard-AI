
import json
import requests
from html.parser import HTMLParser
from uuid import uuid4
from urllib.parse import urlparse, parse_qsl, urlencode, urlunparse

from tools.scope import paced_request


class _ProbeParser(HTMLParser):
    """Recognize our harmless element outside text-only/inert contexts."""

    def __init__(self, token):
        super().__init__()
        self.token = token
        self.blocked = []
        self.found = False

    def handle_starttag(self, tag, attrs):
        if tag in {
            "script", "style", "textarea", "title", "template", "noscript",
            "xmp", "iframe", "noembed", "noframes", "plaintext", "select",
            "svg", "math",
        }:
            self.blocked.append(tag)
        if not self.blocked and tag == "wg-probe":
            self.found |= dict(attrs).get("data-token") == self.token

    def handle_endtag(self, tag):
        if tag in self.blocked:
            index = len(self.blocked) - 1 - self.blocked[::-1].index(tag)
            del self.blocked[index:]


def test_reflected_xss(target, parameter):
    result = {
        "status": "success",
        "target": target,
        "parameter": parameter,
        "tested": False,
        "reflected": False,
        "reflection_context": "not_reflected",
        "findings": [],
        "error": None
    }

    parsed = urlparse(target)

    if parsed.scheme not in ("http", "https"):
        result["status"] = "error"
        result["error"] = "Target must use HTTP or HTTPS."
        return result

    # Restrict this initial detector to the local demo target.
    hostname = (parsed.hostname or "").lower()

    if hostname not in ("127.0.0.1", "localhost", "::1"):
        result["status"] = "error"
        result["error"] = (
            "This initial detector is restricted to localhost targets."
        )
        return result

    marker = "WGXSS" + uuid4().hex

    query = parse_qsl(parsed.query, keep_blank_values=True)
    query = [(key, value) for key, value in query if key != parameter]
    query.append((parameter, marker))

    test_url = urlunparse(
        parsed._replace(query=urlencode(query))
    )

    try:
        response = paced_request(
            requests.get,
            test_url,
            timeout=10,
            allow_redirects=False,
            headers={"User-Agent": "WebGuardAI-Authorized-Test/1.0"}
        )

        result["tested"] = True
        result["http_status"] = response.status_code
        result["content_type"] = response.headers.get("Content-Type")
        result["response_size"] = len(response.content)
        result["marker_reflected"] = marker in response.text
        result["test_url"] = test_url

        if result["marker_reflected"]:
            result["reflected"] = True
            result["reflection_context"] = "non_html_response"
            content_type = (response.headers.get("Content-Type") or "")
            if content_type.split(";", 1)[0].strip().lower() != "text/html":
                return result

            # An inert custom element checks HTML interpretation without
            # executing JavaScript. Reflection alone is not an XSS finding.
            probe = f'<wg-probe data-token="{marker}"></wg-probe>'
            probe_query = [(key, value) for key, value in query if key != parameter]
            probe_query.append((parameter, probe))
            probe_url = urlunparse(parsed._replace(query=urlencode(probe_query)))
            result["reflection_context"] = "unverified_html_reflection"
            probe_response = paced_request(
                requests.get,
                probe_url,
                timeout=10,
                allow_redirects=False,
                headers={"User-Agent": "WebGuardAI-Authorized-Test/1.0"}
            )
            result["context_probe"] = {
                "url": probe_url,
                "status_code": probe_response.status_code,
                "content_type": probe_response.headers.get("Content-Type"),
            }
            probe_type = (probe_response.headers.get("Content-Type") or "")
            if probe_type.split(";", 1)[0].strip().lower() != "text/html":
                result["reflection_context"] = "probe_non_html_response"
                return result

            parser = _ProbeParser(marker)
            parser.feed(probe_response.text)
            if not parser.found:
                result["reflection_context"] = "no_html_element_detected"
                return result

            result["reflection_context"] = "html_element_injection"
            position = probe_response.text.find(marker)

            # Keep evidence small and useful.
            start = max(0, position - 100)
            end = min(len(probe_response.text), position + len(marker) + 100)
            context = probe_response.text[start:end]

            result["findings"].append({
                "type": "HTML_INJECTION_INDICATOR",
                "name": "Unescaped HTML reflection; review for XSS",
                "severity": "MEDIUM",
                "confidence": 0.5,
                "endpoint": parsed.path or "/",
                "parameter": parameter,
                "evidence": context,
                "description": (
                    "A harmless supplied HTML element was recognized in "
                    "the HTML response. This suggests HTML injection; "
                    "JavaScript execution and XSS are not confirmed."
                ),
                "recommendation": (
                    "Review the reflection context and verify that input "
                    "is safely encoded. Perform browser-based verification "
                    "only against the authorized local test application."
                ),
                "status": "potential"
            })

    except requests.RequestException as error:
        result["status"] = "error"
        result["error"] = str(error)

    return result



if __name__ == "__main__":
    result = test_reflected_xss(
        "http://127.0.0.1:3000/rest/products/search",
        "q"
    )

    print(json.dumps(result, indent=4))

