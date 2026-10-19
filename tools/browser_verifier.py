"""Local-only browser verification for a previously detected HTML-injection finding."""

import multiprocessing
from queue import Empty
import time
from urllib.parse import parse_qsl, urlencode, urljoin, urlparse, urlunparse
from uuid import uuid4

from backend.config import origin
from tools.scope import active_policy, is_local_url, ScopeViolation, BudgetExceeded, RequestPolicy, use_policy


def verify_xss_in_browser(target, parameter, timeout_ms=5_000):
    """Check whether a harmless unique JavaScript marker executes in a local page.

    It never displays dialogs, extracts data, changes application state, or
    blocks off-scope redirects. A confirmed result means only that this controlled marker
    executed in the current local browser context.
    """
    if not is_local_url(target) or not parameter:
        return {"status": "error", "verification_status": "not_run", "error": "Target and parameter must refer to a local HTTP/HTTPS page."}
    if not isinstance(timeout_ms, int) or timeout_ms < 1 or timeout_ms > 15_000:
        return {"status": "error", "verification_status": "not_run", "error": "timeout_ms must be between 1 and 15000."}
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return {
            "status": "unavailable", "verification_status": "not_run",
            "error": "Playwright is not installed. Run: python -m pip install playwright; python -m playwright install chromium",
        }

    parsed = urlparse(target)
    token = "wgxss_" + uuid4().hex
    payload = f"<script>window.__webguardXssToken={token!r}</script>"
    query = [(key, value) for key, value in parse_qsl(parsed.query, keep_blank_values=True) if key != parameter]
    query.append((parameter, payload))
    verification_url = urlunparse(parsed._replace(query=urlencode(query), fragment=""))
    policy = active_policy()
    allowed = policy.allowed_origins if policy else frozenset({origin(target)})
    blocked = []
    browser_requests = 0
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True)
            try:
                context = browser.new_context(service_workers="block", accept_downloads=False)
                context.route_web_socket("**/*", lambda websocket: websocket.close())
                def scoped_route(route):
                    nonlocal browser_requests
                    request_url = route.request.url
                    try:
                        if origin(request_url) not in allowed:
                            raise ScopeViolation("Off-scope browser request")
                        if policy:
                            policy.before_request(request_url)
                        browser_requests += 1
                    except (ValueError, ScopeViolation, BudgetExceeded) as error:
                        blocked.append({"url": request_url, "reason": str(error)})
                        route.abort()
                        return
                    response = route.fetch(max_redirects=0, timeout=timeout_ms)
                    if 300 <= response.status < 400:
                        destination = urljoin(request_url, response.headers.get("location", ""))
                        if origin(destination) not in allowed:
                            blocked.append({"url": destination, "reason": "Off-scope browser redirect"})
                            route.abort()
                            return
                    route.fulfill(response=response)
                context.route("**/*", scoped_route)
                page = context.new_page()
                response = page.goto(verification_url, wait_until="domcontentloaded", timeout=timeout_ms)
                if origin(page.url) not in allowed:
                    raise ScopeViolation("Browser left the authorized origin")
                executed = page.evaluate("token => window.__webguardXssToken === token", token)
                return {
                    "status": "success",
                    "verification_status": "confirmed" if executed else "not_reproduced",
                    "browser": "chromium-headless",
                    "http_status": response.status if response else None,
                    "verification_url": verification_url,
                    "marker_executed": bool(executed),
                    "requests_counted": browser_requests,
                    "blocked_requests": blocked,
                }
            finally:
                browser.close()
    except Exception as error:
        return {"status": "error", "verification_status": "not_run", "error": str(error)}


def _browser_child(queue, target, parameter, allowed_origins, max_requests, rate, timeout_ms):
    policy = RequestPolicy(allowed_origins, max_requests=max_requests, requests_per_second=rate)
    with use_policy(policy):
        result = verify_xss_in_browser(target, parameter, timeout_ms=timeout_ms)
    result["requests_counted"] = policy.used
    queue.put(result)


def supervised_verify_xss(target, parameter, timeout_ms=5_000, job_timeout_seconds=30):
    """Bound a Chromium job in a child process and reconcile its request usage."""
    parent_policy = active_policy()
    allowed = list(parent_policy.allowed_origins) if parent_policy else [origin(target)]
    remaining = parent_policy.max_requests - parent_policy.used if parent_policy else 300
    rate = parent_policy.requests_per_second if parent_policy else 5
    if parent_policy:
        parent_policy.check(target)
        delay = max(0.0, 1 / rate - (time.monotonic() - parent_policy.last_request))
        if delay:
            time.sleep(delay)
    context = multiprocessing.get_context("spawn")
    queue = context.Queue(maxsize=1)
    process = context.Process(target=_browser_child, args=(queue, target, parameter, allowed, remaining, rate, timeout_ms))
    process.start()
    try:
        process.join(job_timeout_seconds)
        if process.is_alive():
            process.kill()
            process.join(5)
            if parent_policy:
                parent_policy.used = parent_policy.max_requests
            return {"status": "error", "verification_status": "not_run", "error": "Browser job timed out"}
        try:
            result = queue.get(timeout=1)
        except Empty:
            if parent_policy:
                parent_policy.used = parent_policy.max_requests
            return {"status": "error", "verification_status": "not_run", "error": "Browser job exited without a result"}
        if parent_policy:
            parent_policy.used += result.get("requests_counted", 0)
            parent_policy.last_request = time.monotonic()
        return result
    finally:
        if process.is_alive():
            process.kill()
            process.join(5)
        queue.close()
        queue.join_thread()
