
import requests
import re
import json
import ipaddress

from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse, urldefrag, parse_qs


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)

        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])

        if tag == "script" and attrs.get("src"):
            self.scripts.append(attrs["src"])


def is_local_target(url):
    try:
        parsed = urlparse(url)
        host = parsed.hostname

        if parsed.scheme not in ("http", "https") or not host:
            return False

        if host.lower() == "localhost":
            return True

        return ipaddress.ip_address(host).is_loopback

    except ValueError:
        return False


def discover_endpoints(target, max_pages=30):
    if not is_local_target(target):
        return {
            "status": "error",
            "message": "Only localhost or loopback IP targets are allowed.",
            "endpoints": [],
            "route_candidates": [],
            "js_parameter_candidates": []
        }

    target = target.rstrip("/")
    origin = urlparse(target)
    session = requests.Session()

    queue = [target]
    visited = set()
    endpoints = []
    route_candidates = set()
    script_urls = set()
    js_parameter_candidates = set()

    while queue and len(visited) < max_pages:
        url = queue.pop(0)
        url, _ = urldefrag(url)

        if url in visited:
            continue

        parsed = urlparse(url)

        if (parsed.scheme, parsed.netloc) != (
            origin.scheme, origin.netloc
        ):
            continue

        visited.add(url)

        try:
            response = session.get(
                url,
                timeout=5,
                allow_redirects=False
            )

            content_type = response.headers.get(
                "Content-Type", ""
            )

            endpoints.append({
                "url": url,
                "method": "GET",
                "status_code": response.status_code,
                "content_type": content_type,
                "response_size": len(response.content),
                "parameters": parse_qs(parsed.query)
            })

            if (
                response.status_code != 200
                or "text/html" not in content_type.lower()
            ):
                continue

            parser = PageParser()
            parser.feed(response.text)

            for link in parser.links:
                next_url = urljoin(url, link)
                next_url, _ = urldefrag(next_url)
                p = urlparse(next_url)

                if (
                    (p.scheme, p.netloc)
                    == (origin.scheme, origin.netloc)
                    and next_url not in visited
                    and next_url not in queue
                ):
                    queue.append(next_url)

            for script in parser.scripts:
                script_url = urljoin(url, script)
                script_url, _ = urldefrag(script_url)
                p = urlparse(script_url)

                if (
                    (p.scheme, p.netloc)
                    == (origin.scheme, origin.netloc)
                ):
                    script_urls.add(script_url)

        except requests.RequestException as error:
            endpoints.append({
                "url": url,
                "method": "GET",
                "status_code": None,
                "content_type": None,
                "response_size": None,
                "parameters": parse_qs(parsed.query),
                "error": str(error)
            })

    # Inspect same-origin JavaScript files.
    for script_url in sorted(script_urls):
        try:
            response = session.get(
                script_url,
                timeout=5,
                allow_redirects=False
            )

            if response.status_code != 200:
                continue

            if len(response.content) > 2_000_000:
                continue

            text = response.text

            # Extract parameter names from query-string patterns.
            for name in re.findall(
                r"""[?&]([A-Za-z_][A-Za-z0-9_-]*)=""",
                text
            ):
                js_parameter_candidates.add(
                    (script_url, name, "javascript_query_string")
                )

            # Extract keys from common params: { ... } objects.
            for body in re.findall(
                r"""params\s*:\s*\{([^{}]{1,1000})\}""",
                text
            ):
                for name in re.findall(
                    r"""["']?([A-Za-z_][A-Za-z0-9_-]*)["']?\s*:""",
                    body
                ):
                    js_parameter_candidates.add(
                        (script_url, name, "javascript_params_object")
                    )

            # Extract keys from URLSearchParams({ ... }).
            for body in re.findall(
                r"""URLSearchParams\s*\(\s*\{([^{}]{1,1000})\}\s*\)""",
                text
            ):
                for name in re.findall(
                    r"""["']?([A-Za-z_][A-Za-z0-9_-]*)["']?\s*:""",
                    body
                ):
                    js_parameter_candidates.add(
                        (script_url, name, "javascript_urlsearchparams")
                    )

            # Extract likely routes from JavaScript bundles.
            patterns = [
                r"""["'`](/api/[^"'` ?]+)["'`]""",
                r"""["'`](/rest/[^"'` ?]+)["'`]""",
                r"""["'`](/graphql)["'`]""",
                r"""url:\s*["'`]([^"'` ]+)["'`]""",
                r"""["'`](/[a-zA-Z0-9_/-]+)["'`]"""
            ]

            for pattern in patterns:
                for match in re.findall(pattern, text):
                    route_candidates.add(match)

        except requests.RequestException:
            continue

    return {
        "status": "success",
        "target": target,
        "pages_visited": len(visited),
        "endpoints_found": len(endpoints),
        "scripts_found": len(script_urls),
        "route_candidates_found": len(route_candidates),
        "route_candidates": sorted(route_candidates),
        "js_parameter_candidates": [
            {
                "script_url": script_url,
                "parameter": name,
                "source": source
            }
            for script_url, name, source
            in sorted(js_parameter_candidates)
        ],
        "endpoints": endpoints
    }


def verify_route_candidates(target, candidates, max_checks=20):
    if not is_local_target(target):
        return {
            "status": "error",
            "results": []
        }

    origin = urlparse(target)
    session = requests.Session()
    results = []

    # Prioritize API routes over ordinary frontend routes.
    api_candidates = sorted({
        path for path in candidates
        if path.startswith("/api/") or path.startswith("/rest/")
    })

    for path in api_candidates[:max_checks]:
        if path.startswith("//") or "://" in path:
            continue

        url = urljoin(
            target.rstrip("/") + "/",
            path.lstrip("/")
        )

        parsed_url = urlparse(url)

        if (
            parsed_url.scheme != origin.scheme
            or parsed_url.netloc != origin.netloc
        ):
            continue

        try:
            response = session.get(
                url,
                timeout=5,
                allow_redirects=False
            )

            content_type = response.headers.get(
                "Content-Type", ""
            )

            if "application/json" in content_type.lower():
                classification = "api_like_json_response"
            elif response.status_code in (401, 403):
                classification = "access_restricted"
            elif response.status_code >= 500:
                classification = "server_error_investigate"
            elif "text/html" in content_type.lower():
                classification = "html_response_check_for_fallback"
            else:
                classification = "other_response"

            results.append({
                "url": url,
                "method": "GET",
                "status_code": response.status_code,
                "content_type": content_type,
                "response_size": len(response.content),
                "classification": classification
            })

        except requests.RequestException as error:
            results.append({
                "url": url,
                "method": "GET",
                "status_code": None,
                "error": str(error),
                "classification": "request_failed"
            })

    return {
        "status": "success",
        "candidate_count": len(api_candidates),
        "checked": len(results),
        "results": results
    }


if __name__ == "__main__":
    target = "http://127.0.0.1:3000"

    result = discover_endpoints(target, max_pages=30)

    if result.get("status") == "success":
        result["route_verification"] = verify_route_candidates(
            target,
            result["route_candidates"],
            max_checks=20
        )

    print(json.dumps(result, indent=4))
