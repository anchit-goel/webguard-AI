import socket
import threading
import unittest
from http.server import ThreadingHTTPServer

from demo.xss_lab import LabHandler
from tools.endpoint_discovery import discover_endpoints
from tools.parameter_discovery import discover_parameters
from tools.xss_detector import _ProbeParser, test_reflected_xss


class ReflectionLabTests(unittest.TestCase):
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

    def test_unsafe_html_is_potential_not_confirmed(self):
        result = test_reflected_xss(self.origin + "/unsafe", "q")
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["reflection_context"], "html_element_injection")
        self.assertEqual(len(result["findings"]), 1)
        self.assertEqual(result["findings"][0]["status"], "potential")

    def test_encoded_html_is_not_flagged(self):
        result = test_reflected_xss(self.origin + "/safe", "q")
        self.assertEqual(result["status"], "success")
        self.assertTrue(result["reflected"])
        self.assertEqual(result["reflection_context"], "no_html_element_detected")
        self.assertEqual(result["findings"], [])

    def test_json_reflection_is_not_flagged(self):
        result = test_reflected_xss(self.origin + "/json", "q")
        self.assertEqual(result["status"], "success")
        self.assertTrue(result["reflected"])
        self.assertEqual(result["reflection_context"], "non_html_response")
        self.assertEqual(result["findings"], [])

    def test_idle_browser_connection_does_not_block_scan(self):
        # Browsers may open a TCP connection before sending an HTTP request.
        with socket.create_connection(self.server.server_address, timeout=2):
            result = test_reflected_xss(self.origin + "/unsafe", "q")
        self.assertEqual(result["status"], "success", result.get("error"))
        self.assertEqual(result["reflection_context"], "html_element_injection")

    def test_discovered_forms_feed_the_detector(self):
        discovery = discover_endpoints(self.origin, max_pages=5)
        self.assertEqual(discovery["status"], "success")
        parameters = discover_parameters(self.origin, discovery["endpoints"])
        self.assertEqual(parameters["status"], "success")
        self.assertEqual(parameters["parameters_found"], 4)
        self.assertEqual(
            {(p["url"], p["parameter"], p["source"]) for p in parameters["parameters"]},
            {
                (self.origin + "/unsafe", "q", "html_form"),
                (self.origin + "/safe", "q", "html_form"),
                (self.origin + "/sql/unsafe", "q", "html_form"),
                (self.origin + "/sql/safe", "q", "html_form"),
            },
        )
        for parameter in parameters["parameters"]:
            with self.subTest(url=parameter["url"]):
                result = test_reflected_xss(parameter["url"], parameter["parameter"])
                self.assertEqual(result["status"], "success")
                expected_findings = 1 if parameter["url"] == self.origin + "/unsafe" else 0
                self.assertEqual(len(result["findings"]), expected_findings)

    def test_inert_contexts_are_not_flagged(self):
        probe = '<wg-probe data-token="test"></wg-probe>'
        for html in (
            f'<!-- {probe} -->',
            f"<div title='{probe}'>hello</div>",
            f'<script>const example = `{probe}`;</script>',
            f'<textarea>{probe}</textarea>',
            f'<template>{probe}</template>',
        ):
            with self.subTest(html=html):
                parser = _ProbeParser("test")
                parser.feed(html)
                self.assertFalse(parser.found)


if __name__ == "__main__":
    unittest.main()
