import threading
import unittest
from http.server import ThreadingHTTPServer
from unittest.mock import Mock, patch

import requests

from demo.xss_lab import LabHandler
from tools.sqli_detector import test_sql_injection


class SQLiteLabTests(unittest.TestCase):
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

    def test_unsafe_query_produces_new_sqlite_error_indicator(self):
        result = test_sql_injection(self.origin + "/sql/unsafe", "q")
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["baseline"]["status_code"], 200)
        self.assertEqual(result["probe"]["status_code"], 500)
        self.assertEqual(len(result["findings"]), 1)
        finding = result["findings"][0]
        self.assertEqual(finding["type"], "SQL_INJECTION_INDICATOR")
        self.assertEqual(finding["status"], "potential")
        self.assertIn("sqlite_error", finding["evidence"]["matched_indicators"])

    def test_parameterized_query_is_not_flagged_despite_different_results(self):
        result = test_sql_injection(self.origin + "/sql/safe", "q")
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["baseline"]["status_code"], 200)
        self.assertEqual(result["probe"]["status_code"], 200)
        self.assertEqual(result["findings"], [])
        comparison = next(o for o in result["observations"] if o["name"] == "response_comparison")
        self.assertEqual(comparison["status"], "different")

    def test_parameterized_query_can_find_name_containing_apostrophe(self):
        response = requests.get(
            self.origin + "/sql/safe", params={"q": "O'Reilly notebook"}, timeout=5,
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"products": ["O'Reilly notebook"]})

    def test_same_existing_error_in_both_responses_is_not_flagged(self):
        for body in ("SQLITE_ERROR: database unavailable", "Internal server error"):
            with self.subTest(body=body), patch("tools.sqli_detector.requests.Session") as session:
                session.return_value.get.return_value = Mock(
                    status_code=500, text=body, content=body.encode(),
                    headers={"Content-Type": "text/plain"},
                )
                result = test_sql_injection(self.origin + "/sql/unsafe", "q")
                self.assertEqual(result["status"], "success")
                self.assertEqual(result["findings"], [])


if __name__ == "__main__":
    unittest.main()
