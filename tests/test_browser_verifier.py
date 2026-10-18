import threading
import unittest
from http.server import ThreadingHTTPServer

from demo.xss_lab import LabHandler
from tools.browser_verifier import verify_xss_in_browser
from tools.finding_verifier import verify_finding
from tools.xss_detector import test_reflected_xss


class BrowserVerifierTests(unittest.TestCase):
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

    def test_unsafe_page_executes_harmless_marker(self):
        result = verify_xss_in_browser(self.origin + "/unsafe", "q")
        self.assertEqual(result["status"], "success", result)
        self.assertEqual(result["verification_status"], "confirmed")
        self.assertTrue(result["marker_executed"])

    def test_safe_page_does_not_execute_marker(self):
        result = verify_xss_in_browser(self.origin + "/safe", "q")
        self.assertEqual(result["status"], "success", result)
        self.assertEqual(result["verification_status"], "not_reproduced")
        self.assertFalse(result["marker_executed"])

    def test_finding_verifier_confirms_local_html_execution(self):
        finding = test_reflected_xss(self.origin + "/unsafe", "q")["findings"][0]
        result = verify_finding(self.origin, finding, browser_verify=True)
        self.assertEqual(result["status"], "success", result)
        self.assertEqual(result["verification_status"], "confirmed")
        self.assertEqual(result["final_finding_status"], "confirmed")

    def test_external_target_is_rejected(self):
        result = verify_xss_in_browser("https://example.com", "q")
        self.assertEqual(result["status"], "error")


if __name__ == "__main__":
    unittest.main()
