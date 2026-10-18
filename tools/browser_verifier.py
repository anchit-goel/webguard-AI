"""Local-only browser verification for a previously detected HTML-injection finding."""

from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
from uuid import uuid4

from tools.scope import is_local_url


def verify_xss_in_browser(target, parameter, timeout_ms=5_000):
    """Check whether a harmless unique JavaScript marker executes in a local page.

    It never displays dialogs, extracts data, changes application state, or
    follows redirects. A confirmed result means only that this controlled marker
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
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True)
            try:
                page = browser.new_page()
                response = page.goto(verification_url, wait_until="domcontentloaded", timeout=timeout_ms)
                executed = page.evaluate("token => window.__webguardXssToken === token", token)
                return {
                    "status": "success",
                    "verification_status": "confirmed" if executed else "not_reproduced",
                    "browser": "chromium-headless",
                    "http_status": response.status if response else None,
                    "verification_url": verification_url,
                    "marker_executed": bool(executed),
                }
            finally:
                browser.close()
    except Exception as error:
        return {"status": "error", "verification_status": "not_run", "error": str(error)}
