import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from sqlalchemy import select

from backend.agent.registry import ToolRegistry, _sanitize
from backend.agent.loop import _options
from backend.config import Settings
from backend.db import Base, make_engine, make_session_factory
from backend.models import Endpoint, Evidence, Finding, ObservedInput, Scan, Target, ToolExecution, User, Verification, now
from demo.xss_lab import LabHandler
from tools.scope import RequestPolicy, ScopeViolation


class RegistryPolicyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), LabHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.engine = make_engine("sqlite:///" + (Path(self.tmp.name) / "scan.db").as_posix())
        Base.metadata.create_all(self.engine)
        self.factory = make_session_factory(self.engine)
        with self.factory.begin() as db:
            user = User(username="owner", password_hash="hash")
            db.add(user)
            db.flush()
            target = Target(owner_id=user.id, submitted_url=self.url, canonical_url=self.url + "/", allowed_origins=[self.url])
            db.add(target)
            db.flush()
            scan = Scan(owner_id=user.id, target_id=target.id, scope={"origins": [self.url]}, limits={"requests": 300, "requests_per_second": 100, "discovery_pages": 30, "route_checks": 20}, authorized_at=now(), authorized_by=user.id, state={})
            db.add(scan)
            db.flush()
            self.scan_id = scan.id
            observed = ObservedInput(scan_id=scan.id, url=self.url + "/unsafe?q=hello", parameter="q", method="GET", source="html_form")
            db.add(observed)
            db.flush()
            self.input_id = observed.id
        self.registry = ToolRegistry(self.factory, Settings())

    def tearDown(self):
        self.engine.dispose()
        self.tmp.cleanup()

    def test_invalid_and_foreign_input_dispatch_no_request(self):
        with patch("backend.agent.registry.test_reflected_xss") as detector:
            for name, args in (("shell", {}), ("test_reflected_xss", {"input_id": "wrong"}), ("test_reflected_xss", {"input_id": self.input_id, "url": "http://example.com"})):
                with self.subTest(name=name, args=args), self.assertRaises(ValueError):
                    self.registry.execute(self.scan_id, name, args)
            detector.assert_not_called()

    def test_supported_result_persists_finding_and_evidence(self):
        policy = RequestPolicy([self.url], max_requests=10, requests_per_second=100)
        output = self.registry.execute(self.scan_id, "test_reflected_xss", {"input_id": self.input_id}, policy=policy)
        self.assertEqual(output["status"], "success")
        self.assertEqual(policy.used, 2)
        with self.factory() as db:
            finding = db.scalar(select(Finding).where(Finding.scan_id == self.scan_id))
            self.assertEqual(finding.url, self.url + "/unsafe?q=hello")
            self.assertEqual(finding.status, "potential")
            self.assertEqual(db.get(Evidence, finding.evidence_ids[0]).source_tool, "test_reflected_xss")
            self.assertEqual(db.scalar(select(ToolExecution).where(ToolExecution.scan_id == self.scan_id)).status, "success")

    def test_multi_request_budget_stops_inside_detector(self):
        policy = RequestPolicy([self.url], max_requests=1, requests_per_second=100)
        output = self.registry.execute(self.scan_id, "test_reflected_xss", {"input_id": self.input_id}, policy=policy)
        self.assertEqual(output["status"], "blocked")
        self.assertEqual(policy.used, 1)
        with self.factory() as db:
            self.assertEqual(db.scalar(select(Finding).where(Finding.scan_id == self.scan_id)), None)

    def test_policy_rejects_other_port_before_counting(self):
        policy = RequestPolicy([self.url], max_requests=10, requests_per_second=100)
        with self.assertRaises(ScopeViolation):
            policy.before_request("http://127.0.0.1:9/off-scope")
        self.assertEqual(policy.used, 0)

    def test_persisted_result_redacts_session_values(self):
        redactions = []
        result = _sanitize({"error": "GET /?session=abc123 failed", "Authorization": "Bearer secret"}, redactions)
        self.assertNotIn("abc123", str(result))
        self.assertNotIn("Bearer secret", str(result))
        self.assertTrue(redactions)

    def test_tls_uses_only_explicit_https_origin_and_server_ca(self):
        https_origin = "https://127.0.0.1:3443"
        with self.factory.begin() as db:
            scan = db.get(Scan, self.scan_id)
            scan.scope = {"origins": [self.url, https_origin]}
        self.registry = ToolRegistry(self.factory, Settings(tls_ca_file="configured-lab-ca.pem"))
        with self.factory() as db:
            options = _options(db, db.get(Scan, self.scan_id))
            self.assertIn({"name": "tls_analysis", "arguments": {"origin_index": 1}}, options)
        with patch("backend.agent.registry.analyze_tls", return_value={"status": "not_configured", "target": https_origin + "/"}) as tool:
            output = self.registry.execute(self.scan_id, "tls_analysis", {"origin_index": 1})
            tool.assert_called_once_with(https_origin + "/", ca_file="configured-lab-ca.pem")
        self.assertEqual(output["status"], "success")
        with patch("backend.agent.registry.analyze_tls") as tool:
            with self.assertRaises(ValueError):
                self.registry.execute(self.scan_id, "tls_analysis", {"origin_index": 0})
            tool.assert_not_called()

    def test_browser_confirmation_and_sql_reproduction_apply_distinct_statuses(self):
        self.registry.execute(self.scan_id, "test_reflected_xss", {"input_id": self.input_id})
        with self.factory() as db:
            html = db.scalar(select(Finding).where(Finding.scan_id == self.scan_id, Finding.source_type == "HTML_INJECTION_INDICATOR"))
            html_id = html.id
        result = self.registry.execute(self.scan_id, "verify_finding", {"finding_id": html_id, "browser_verify": True})
        self.assertEqual(result["status"], "success", result)
        with self.factory() as db:
            html = db.get(Finding, html_id)
            self.assertEqual(html.status, "confirmed")
            self.assertEqual(html.effective_severity, "HIGH")
            self.assertEqual(html.verified_classification, "REFLECTED_XSS")
        with patch("backend.agent.registry.verify_finding", return_value={"status": "error", "verification_status": "not_run", "error": "connection failed"}):
            self.registry.execute(self.scan_id, "verify_finding", {"finding_id": html_id, "browser_verify": True})
        with self.factory() as db:
            self.assertEqual(db.get(Finding, html_id).status, "confirmed")
            history = list(db.scalars(select(Verification).where(Verification.finding_id == html_id).order_by(Verification.attempt)))
            self.assertEqual([x.applied_status for x in history], ["confirmed", "confirmed"])
            self.assertEqual(history[-1].outcome, "not_run")
        with self.factory.begin() as db:
            sql_input = ObservedInput(scan_id=self.scan_id, url=self.url + "/sql/unsafe", parameter="q", method="GET", source="html_form")
            db.add(sql_input); db.flush()
            sql_input_id = sql_input.id
        self.registry.execute(self.scan_id, "test_sql_injection", {"input_id": sql_input_id})
        with self.factory() as db:
            sql = db.scalar(select(Finding).where(Finding.scan_id == self.scan_id, Finding.source_type == "SQL_INJECTION_INDICATOR"))
            sql_id = sql.id
        self.registry.execute(self.scan_id, "verify_finding", {"finding_id": sql_id, "browser_verify": False})
        with self.factory() as db:
            self.assertEqual(db.get(Finding, sql_id).status, "potential")

    def test_cookie_attribute_finding_confirms_from_original_evidence(self):
        with self.factory.begin() as db:
            endpoint = Endpoint(scan_id=self.scan_id, url=self.url + "/cookies/weak", method="GET", source="crawler", status_code=200)
            db.add(endpoint); db.flush()
            endpoint_id = endpoint.id
        self.registry.execute(self.scan_id, "http_analysis", {"endpoint_id": endpoint_id})
        with self.factory() as db:
            cookie = db.scalar(select(Finding).where(Finding.scan_id == self.scan_id, Finding.source_type == "COOKIE_SECURITY"))
            cookie_id = cookie.id
        output = self.registry.execute(self.scan_id, "verify_finding", {"finding_id": cookie_id, "browser_verify": False})
        self.assertEqual(output["result"]["verification_status"], "reproduced")
        with self.factory() as db:
            self.assertEqual(db.get(Finding, cookie_id).status, "confirmed")


class BrowserScopeTests(unittest.TestCase):
    def test_redirect_to_unapproved_local_port_is_blocked(self):
        class Destination(BaseHTTPRequestHandler):
            hits = 0
            def do_GET(self):
                type(self).hits += 1
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"<html>wrong destination</html>")
            def log_message(self, *_):
                pass
        destination = ThreadingHTTPServer(("127.0.0.1", 0), Destination)
        destination_thread = threading.Thread(target=destination.serve_forever, daemon=True)
        destination_thread.start()
        location = f"http://127.0.0.1:{destination.server_port}/"
        class Redirect(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(302)
                self.send_header("Location", location)
                self.end_headers()
            def log_message(self, *_):
                pass
        source = ThreadingHTTPServer(("127.0.0.1", 0), Redirect)
        source_thread = threading.Thread(target=source.serve_forever, daemon=True)
        source_thread.start()
        try:
            from tools.browser_verifier import verify_xss_in_browser
            result = verify_xss_in_browser(f"http://127.0.0.1:{source.server_port}/", "q")
            self.assertNotEqual(result.get("verification_status"), "confirmed")
            self.assertEqual(Destination.hits, 0)
        finally:
            source.shutdown(); source.server_close(); source_thread.join()
            destination.shutdown(); destination.server_close(); destination_thread.join()

    def test_unapproved_subresource_is_blocked_before_dispatch(self):
        class Destination(BaseHTTPRequestHandler):
            hits = 0
            def do_GET(self):
                type(self).hits += 1
                self.send_response(200); self.end_headers(); self.wfile.write(b"image")
            def log_message(self, *_): pass
        destination = ThreadingHTTPServer(("127.0.0.1", 0), Destination)
        destination_thread = threading.Thread(target=destination.serve_forever, daemon=True); destination_thread.start()
        image_url = f"http://127.0.0.1:{destination.server_port}/pixel"
        class Source(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers()
                self.wfile.write(f'<html><img src="{image_url}"></html>'.encode())
            def log_message(self, *_): pass
        source = ThreadingHTTPServer(("127.0.0.1", 0), Source)
        source_thread = threading.Thread(target=source.serve_forever, daemon=True); source_thread.start()
        try:
            from tools.browser_verifier import verify_xss_in_browser
            result = verify_xss_in_browser(f"http://127.0.0.1:{source.server_port}/", "q")
            self.assertEqual(result["status"], "success", result)
            self.assertEqual(Destination.hits, 0)
            self.assertTrue(any(x["url"] == image_url for x in result["blocked_requests"]))
        finally:
            source.shutdown(); source.server_close(); source_thread.join()
            destination.shutdown(); destination.server_close(); destination_thread.join()
