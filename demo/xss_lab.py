"""Loopback-only reflection lab. Run: python -m demo.xss_lab"""

import json
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from demo.sqlite_examples import search_products


class LabHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        value = parse_qs(parsed.query, keep_blank_values=True).get("q", [""])[0]
        content_type = "text/html; charset=utf-8"
        cookie_header = None
        status_code = 200
        if parsed.path == "/":
            body = """<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>WebGuard reflection lab</title></head>
<body>
  <h1>WebGuard reflection lab</h1>
  <p>Compare how these two local pages display your search input.</p>
  <h2>Unsafe reflection</h2>
  <form action="/unsafe" method="get">
    <label>Search <input name="q" value="hello"></label>
    <button type="submit">Try unsafe page</button>
  </form>
  <h2>Safely encoded reflection</h2>
  <form action="/safe" method="get">
    <label>Search <input name="q" value="hello"></label>
    <button type="submit">Try safe page</button>
  </form>
  <h2>Cookie attribute examples</h2>
  <p><a href="/cookies/weak">Cookie with missing attributes</a></p>
  <p><a href="/cookies/secure">Cookie with Secure, HttpOnly and SameSite</a></p>
  <p>These examples inspect cookie headers. This lab still uses HTTP;
     HTTPS transport is a separate check.</p>
  <h2>SQL query examples</h2>
  <p><a href="/sql">Compare unsafe and parameterized SQLite queries</a></p>
</body>
</html>"""
        elif parsed.path == "/sql":
            body = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>SQLite query lab</title></head>
<body>
  <h1>SQLite query comparison</h1>
  <p>These examples search disposable dummy product data.</p>
  <h2>Unsafe query construction</h2>
  <form action="/sql/unsafe" method="get">
    <label>Product <input name="q" value="webguardtest"></label>
    <button type="submit">Try unsafe query</button>
  </form>
  <h2>Parameterized query</h2>
  <form action="/sql/safe" method="get">
    <label>Product <input name="q" value="webguardtest"></label>
    <button type="submit">Try parameterized query</button>
  </form>
  <a href="/">Back to lab</a>
</body></html>"""
        elif parsed.path in ("/sql/unsafe", "/sql/safe"):
            status_code, result = search_products(
                value, parameterized=parsed.path == "/sql/safe"
            )
            content_type = "application/json; charset=utf-8"
            body = json.dumps(result)
        elif parsed.path == "/unsafe":
            # Deliberately unsafe, exclusively for this local test fixture.
            body = f"<!doctype html><html><body>Search: {value}</body></html>"
        elif parsed.path == "/safe":
            body = f"<!doctype html><html><body>Search: {escape(value)}</body></html>"
        elif parsed.path == "/json":
            content_type = "application/json; charset=utf-8"
            body = json.dumps({"q": value})
        elif parsed.path == "/cookies/weak":
            cookie_header = "demo_session=weak-example; Path=/cookies/weak"
            body = (
                "<!doctype html><html><body><h1>Missing cookie attributes</h1>"
                "<p>This response sets a dummy cookie without Secure, HttpOnly "
                "or SameSite.</p><a href='/'>Back to lab</a></body></html>"
            )
        elif parsed.path == "/cookies/secure":
            cookie_header = (
                "demo_session=configured-example; Path=/cookies/secure; "
                "Secure; HttpOnly; SameSite=Lax"
            )
            body = (
                "<!doctype html><html><body><h1>Configured cookie attributes</h1>"
                "<p>This response includes Secure, HttpOnly and SameSite=Lax. "
                "It demonstrates header inspection, not HTTPS transport "
                "or browser cookie acceptance.</p>"
                "<a href='/'>Back to lab</a></body></html>"
            )
        else:
            self.send_error(404)
            return
        data = body.encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if cookie_header:
            self.send_header("Set-Cookie", cookie_header)
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 3001), LabHandler) as server:
        print("Local reflection lab: http://127.0.0.1:3001/", flush=True)
        print("Compare with /safe?q=hello and /json?q=hello. Ctrl+C stops the lab.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
