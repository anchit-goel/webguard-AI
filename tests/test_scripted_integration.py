"""Full local workflow with a clearly labeled scripted planner; no live LLM/Nmap claims."""

import threading
import time
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from fastapi.testclient import TestClient

from backend.agent.loop import run_scan
from backend.agent.provider import ScriptedProvider
from backend.auth import provision_user
from backend.config import Limits, Settings
from backend.db import Base, make_engine, make_session_factory
from backend.main import create_app
from demo.xss_lab import LabHandler


class ScriptedIntegrationTests(unittest.TestCase):
    def test_local_lab_persists_findings_trace_score_and_report(self):
        lab = ThreadingHTTPServer(("127.0.0.1", 0), LabHandler)
        thread = threading.Thread(target=lab.serve_forever, daemon=True)
        thread.start()
        with TemporaryDirectory() as directory:
            engine = make_engine("sqlite:///" + (Path(directory) / "integration.db").as_posix())
            Base.metadata.create_all(engine)
            factory = make_session_factory(engine)
            provision_user(factory, "analyst", "correct horse battery staple")
            settings = Settings(report_dir=Path(directory) / "reports", limits=Limits(requests_per_second=100))
            priority = ["nmap_scan", "http_analysis", "endpoint_discovery", "route_verification", "parameter_discovery", "test_reflected_xss", "test_sql_injection", "verify_finding", "finish_assessment"]
            def choose(state, options):
                selected = min(options, key=lambda item: priority.index(item["name"]))
                arguments = dict(selected["arguments"])
                if selected["name"] == "finish_assessment":
                    arguments = {"summary": f"Recorded {len(state['findings'])} findings from local checks.", "coverage_explanation": "Nmap executable unavailable; local HTTP, input, and verification checks attempted."}
                return {"name": selected["name"], "arguments": arguments}
            provider = ScriptedProvider([choose] * 60)
            def runner(scan_id, session_factory, config, cancelled):
                return run_scan(scan_id, session_factory, config, cancelled, provider=provider)
            try:
                with TestClient(create_app(settings, factory, runner)) as client:
                    login = client.post("/api/auth/login", json={"username": "analyst", "password": "correct horse battery staple"})
                    headers = {"Authorization": "Bearer " + login.json()["access_token"]}
                    url = f"http://127.0.0.1:{lab.server_port}/"
                    target = client.post("/api/targets", headers=headers, json={"url": url}).json()
                    scan_response = client.post("/api/scans", headers=headers, json={"target_id": target["id"], "authorized": True})
                    self.assertEqual(scan_response.status_code, 202, scan_response.text)
                    scan_id = scan_response.json()["id"]
                    for _ in range(500):
                        scan = client.get(f"/api/scans/{scan_id}", headers=headers).json()
                        if scan["status"] in {"completed", "partial", "failed", "cancelled"}:
                            break
                        time.sleep(0.05)
                    self.assertEqual(scan["status"], "partial", scan)
                    self.assertIsNotNone(scan["security_score"])
                    findings = client.get(f"/api/scans/{scan_id}/findings?limit=100", headers=headers).json()["items"]
                    self.assertTrue(any(x["type"] == "HTML_INJECTION_INDICATOR" and x["status"] == "confirmed" and "/unsafe" in x["url"] for x in findings))
                    self.assertTrue(any(x["type"] == "SQL_INJECTION_INDICATOR" and x["status"] == "potential" and "/sql/unsafe" in x["url"] for x in findings))
                    self.assertTrue(any(x["type"] == "COOKIE_SECURITY" and "/cookies/weak" in x["url"] for x in findings))
                    self.assertFalse(any(x["type"] in {"HTML_INJECTION_INDICATOR", "SQL_INJECTION_INDICATOR"} and x["status"] == "confirmed" and "/safe" in x["url"] for x in findings))
                    actions = client.get(f"/api/scans/{scan_id}/actions?limit=100", headers=headers).json()["items"]
                    self.assertGreater(len(actions), 5)
                    self.assertTrue(all(x["execution_mode"] == "scripted_test" for x in actions))
                    report = client.post(f"/api/scans/{scan_id}/reports", headers=headers)
                    self.assertEqual(report.status_code, 201, report.text)
                    self.assertEqual(report.json()["summary"]["security_score"], scan["security_score"])
                    self.assertEqual(client.get(report.json()["download_url"], headers=headers).status_code, 200)
            finally:
                engine.dispose()
        lab.shutdown(); lab.server_close(); thread.join()
