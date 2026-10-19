
from urllib.parse import urlparse, parse_qs, urljoin
import requests
from bs4 import BeautifulSoup

from tools.scope import paced_request, require_local_url, same_origin


def discover_parameters(
    target,
    endpoints,
    route_candidates=None,
    js_parameter_candidates=None
):
    try:
        require_local_url(target)
    except ValueError as error:
        return {"status": "error", "parameters_found": 0, "parameters": [], "error": str(error)}
    results = []
    request_errors = []
    seen = set()
    target_origin = urlparse(target)

    def add_parameter(url, name, source, method="GET"):
        key = (url, name, source, method)

        if name and key not in seen:
            seen.add(key)
            results.append({
                "url": url,
                "parameter": name,
                "source": source,
                "method": method
            })

    def is_same_origin(url):
        parsed = urlparse(url)
        return same_origin(target, url)

    # Inspect endpoint query strings and HTML forms
    for endpoint in endpoints:
        url = endpoint.get("url", "")
        if not url or not is_same_origin(url):
            continue

        for name in parse_qs(urlparse(url).query, keep_blank_values=True):
            add_parameter(url, name, "query")

        try:
            response = paced_request(requests.get, url, timeout=5, allow_redirects=False)
            if response.status_code != 200:
                continue
            if "text/html" not in response.headers.get(
                "Content-Type", ""
            ).lower():
                continue

            soup = BeautifulSoup(response.text, "html.parser")

            for form in soup.find_all("form"):
                action = urljoin(url, form.get("action") or url)
                method = (form.get("method") or "GET").strip().upper()

                if not is_same_origin(action):
                    continue

                for field in form.find_all(
                    ["input", "textarea", "select"]
                ):
                    name = field.get("name")
                    if name:
                        add_parameter(action, name, "html_form", method)

        except requests.RequestException as error:
            request_errors.append({"url": url, "error": str(error)})

    # Extract query parameters from route candidates
    for candidate in route_candidates or []:
        url = urljoin(target.rstrip("/") + "/", candidate)

        if not is_same_origin(url):
            continue

        for name in parse_qs(urlparse(url).query):
            add_parameter(url, name, "route_candidate")

    # Record parameter names discovered in JavaScript.
    for candidate in js_parameter_candidates or []:
        name = candidate.get("parameter")
        script_url = candidate.get("script_url")

        if name and script_url:
            key = (script_url, name, candidate.get("source", "javascript"))

            if key not in seen:
                seen.add(key)
                results.append({
                    "url": script_url,
                    "parameter": name,
                    "source": candidate.get("source", "javascript"),
                    "source_url": script_url
                })

    return {
        "status": "partial" if request_errors else "success",
        "parameters_found": len(results),
        "parameters": results,
        "request_errors": request_errors,
    }
