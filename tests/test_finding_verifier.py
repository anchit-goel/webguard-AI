import threading
import unittest
from http.server import ThreadingHTTPServer

from demo.xss_lab import LabHandler
from tools.finding_verifier import verify_finding
from tools.http_analyzer import analyze_http
from tools.sqli_detector import test_sql_injection
from tools.xss_detector import test_reflected_xss


class FindingVerifierTests(unittest.TestCase):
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

    def test_sql_reproduction_stays_potential(self):
        finding = test_sql_injection(self.origin + "/sql/unsafe", "q")["findings"][0]
        result = verify_finding(self.origin, finding)
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["verification_status"], "reproduced")
        self.assertEqual(result["final_finding_status"], "potential")

    def test_html_reproduction_stays_potential(self):
        finding = test_reflected_xss(self.origin + "/unsafe", "q")["findings"][0]
        result = verify_finding(self.origin, finding)
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["verification_status"], "reproduced")
        self.assertEqual(result["final_finding_status"], "potential")

    def test_cookie_configuration_reproduction_is_confirmed(self):
        report = analyze_http(self.origin + "/cookies/weak")
        finding = next(item for item in report["findings"] if item["type"] == "COOKIE_SECURITY")
        result = verify_finding(self.origin, finding)
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["verification_status"], "reproduced")
        self.assertEqual(result["final_finding_status"], "confirmed")

    def test_external_endpoint_is_rejected(self):
        result = verify_finding(self.origin, {
            "type": "SQL_INJECTION_INDICATOR", "endpoint": "https://example.com", "parameter": "q",
        })
        self.assertEqual(result["status"], "error")

    def test_unknown_finding_type_is_unsupported(self):
        result = verify_finding(self.origin, {"type": "UNKNOWN", "endpoint": "/"})
        self.assertEqual(result["status"], "unsupported")


if __name__ == "__main__":
    unittest.main()
