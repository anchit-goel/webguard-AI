import io
import threading
import unittest
from contextlib import redirect_stdout
from http.server import ThreadingHTTPServer
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlparse

from demo.xss_lab import LabHandler
from tools.input_testing import run_discovered_tests
from tools.nmap_scanner import scan_target
from tools.parameter_discovery import discover_parameters
from tools.run_assessment import run_assessment
from tools.sqli_detector import test_sql_injection


class InputSelectionTests(unittest.TestCase):
    def test_selects_supported_unique_inputs_with_limit(self):
        origin = "http://127.0.0.1:3001"
        def entry(path, **extra):
            return dict(url=origin + path, parameter="q", source="html_form", method="GET") | extra
        candidates = [
            entry("/unsafe"), entry("/unsafe"),
            entry("/main.js", source="javascript_query_string"),
            entry("/post", method="POST"),
            entry("/route", source="route_candidate"),
            entry("/external", url="http://example.invalid/search"),
            entry("/safe"), entry("/over-limit"),
        ]
        with patch("tools.input_testing.test_sql_injection", return_value={"status": "success", "findings": []}) as sql, \
             patch("tools.input_testing.test_reflected_xss", return_value={"status": "success", "findings": []}) as xss:
            result = run_discovered_tests(origin, candidates, max_inputs=2)
        self.assertEqual([item["url"] for item in result["selected_inputs"]], [origin + "/unsafe", origin + "/safe"])
        self.assertEqual(len(result["skipped_inputs"]), 6)
        self.assertEqual(sql.call_count, 2)
        self.assertEqual(xss.call_count, 2)

    def test_no_candidates_skips_both_tools(self):
        with patch("tools.input_testing.test_sql_injection") as sql, patch("tools.input_testing.test_reflected_xss") as xss:
            result = run_discovered_tests("http://127.0.0.1:3001", [])
        sql.assert_not_called()
        xss.assert_not_called()
        self.assertEqual(result["sqli_analysis"]["status"], "skipped")
        self.assertEqual(result["xss_analysis"]["status"], "skipped")

    def test_tool_failure_remains_visible(self):
        candidates = [{"url": "http://127.0.0.1/search?q=", "parameter": "q", "source": "query"}]
        with patch("tools.input_testing.test_sql_injection", return_value={"status": "error", "error": "timeout", "findings": []}), \
             patch("tools.input_testing.test_reflected_xss", return_value={"status": "success", "findings": []}):
            result = run_discovered_tests("http://127.0.0.1", candidates)
        self.assertEqual(result["sqli_analysis"]["status"], "error")
        self.assertEqual(result["sqli_analysis"]["results"][0]["error"], "timeout")

    def test_discovery_preserves_form_methods_and_blank_queries(self):
        response = Mock(status_code=200, headers={"Content-Type": "text/html"}, text='<form method="post" action="/submit"><input name="message"></form>')
        with patch("tools.parameter_discovery.requests.get", return_value=response) as get:
            result = discover_parameters("http://127.0.0.1", [{"url": "http://127.0.0.1/?q="}])
        self.assertEqual([(p["parameter"], p["method"]) for p in result["parameters"]], [("q", "GET"), ("message", "POST")])
        self.assertFalse(get.call_args.kwargs["allow_redirects"])

    def test_sqli_replaces_existing_parameter(self):
        response = Mock(status_code=200, headers={"Content-Type": "application/json"}, text='{}', content=b'{}')
        with patch("tools.sqli_detector.requests.Session") as session:
            session.return_value.get.return_value = response
            result = test_sql_injection("http://127.0.0.1/search?q=old&lang=en&q=duplicate", "q")
        self.assertEqual(result["status"], "success")
        for call in session.return_value.get.call_args_list:
            self.assertEqual(parse_qs(urlparse(call.args[0]).query), {"lang": ["en"]})
            self.assertEqual(list(call.kwargs["params"]), ["q"])

    def test_nmap_receives_selected_port(self):
        process = Mock(returncode=0, stdout="<nmaprun/>")
        with patch("tools.nmap_scanner.shutil.which", return_value="nmap"), patch("tools.nmap_scanner.subprocess.run", return_value=process) as run:
            result = scan_target("127.0.0.1", port=3001)
        command = run.call_args.args[0]
        self.assertEqual(command[command.index("-p") + 1], "3001")
        self.assertEqual(result["status"], "completed")
        with patch("tools.nmap_scanner.subprocess.run") as run:
            self.assertEqual(scan_target("127.0.0.1", port=0)["status"], "failed")
            run.assert_not_called()

    def test_runner_uses_forms_on_live_lab(self):
        # Real HTTP discovery and detectors; external Nmap/TLS are isolated here.
        with ThreadingHTTPServer(("127.0.0.1", 0), LabHandler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            origin = f"http://127.0.0.1:{server.server_port}"
            try:
                with patch("tools.run_assessment.scan_target", return_value={"status": "completed", "hosts": []}) as nmap, \
                     patch("tools.run_assessment.analyze_tls", return_value={"status": "not_configured"}), redirect_stdout(io.StringIO()):
                    report = run_assessment(origin)
                nmap.assert_called_once_with("127.0.0.1", port=server.server_port)
                self.assertEqual(len(report["input_selection"]["selected_inputs"]), 4)
                results = report["xss_analysis"]["results"]
                self.assertEqual({r["target"] for r in results}, {
                    origin + "/unsafe", origin + "/safe",
                    origin + "/sql/unsafe", origin + "/sql/safe",
                })
                self.assertEqual(len(report["xss_analysis"]["findings"]), 1)
                self.assertEqual(report["xss_analysis"]["findings"][0]["endpoint"], "/unsafe")
                self.assertEqual(report["sqli_analysis"]["status"], "success")
                self.assertEqual(len(report["sqli_analysis"]["findings"]), 1)
                self.assertEqual(report["sqli_analysis"]["findings"][0]["endpoint"], "/sql/unsafe")
                self.assertEqual(report["sqli_analysis"]["findings"][0]["status"], "potential")
                self.assertEqual(report["total_findings"], len(report["findings"]))
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
