"""Live HTTP cookie examples plus explicitly simulated HTTPS responses."""

import threading
import unittest
from http.server import ThreadingHTTPServer
from types import SimpleNamespace

from urllib3._collections import HTTPHeaderDict

from demo.xss_lab import LabHandler
from tools.http_analyzer import analyze_cookies, analyze_http


class CookieLabTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), LabHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.origin = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def test_weak_cookie_has_missing_attribute_finding(self):
        result = analyze_http(self.origin + "/cookies/weak")
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["status_code"], 200)
        self.assertEqual(len(result["cookies"]), 1)
        cookie = result["cookies"][0]
        self.assertFalse(cookie["secure"])
        self.assertFalse(cookie["httponly"])
        self.assertIsNone(cookie["samesite"])
        # Current analyzer flags missing Secure only on HTTPS responses.
        self.assertEqual(set(cookie["missing_attributes"]), {"HttpOnly", "SameSite"})
        findings = [f for f in result["findings"] if f["type"] == "COOKIE_SECURITY"]
        self.assertEqual(len(findings), 1)
        self.assertEqual(findings[0]["status"], "potential")
        self.assertEqual(findings[0]["endpoint"], self.origin + "/cookies/weak")
        self.assertNotIn("weak-example", findings[0]["evidence"])

    def test_configured_cookie_has_no_cookie_finding(self):
        result = analyze_http(self.origin + "/cookies/secure")
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["status_code"], 200)
        self.assertEqual(len(result["cookies"]), 1)
        cookie = result["cookies"][0]
        self.assertTrue(cookie["secure"])
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertEqual(cookie["missing_attributes"], [])
        self.assertEqual([f for f in result["findings"] if f["type"] == "COOKIE_SECURITY"], [])

    def test_page_without_cookies_has_no_cookie_finding(self):
        result = analyze_http(self.origin + "/safe")
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["cookies"], [])
        self.assertEqual([f for f in result["findings"] if f["type"] == "COOKIE_SECURITY"], [])

    def test_simulated_https_checks_secure_and_separate_cookie_headers(self):
        # No TLS connection is made: test the HTTPS branch of attribute analysis.
        headers = HTTPHeaderDict()
        headers.add("Set-Cookie", "weak=dummy; Path=/")
        headers.add("Set-Cookie", "configured=dummy; Path=/; Secure; HttpOnly; SameSite=Lax")
        response = SimpleNamespace(
            url="https://127.0.0.1/cookies",
            raw=SimpleNamespace(headers=headers),
        )
        checks, findings = analyze_cookies(response)
        self.assertEqual(len(checks), 2)
        self.assertEqual(set(checks[0]["missing_attributes"]), {"Secure", "HttpOnly", "SameSite"})
        self.assertEqual(checks[1]["missing_attributes"], [])
        self.assertEqual(len(findings), 1)
        self.assertEqual(findings[0]["name"], "weak")


if __name__ == "__main__":
    unittest.main()
