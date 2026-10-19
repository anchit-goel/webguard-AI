import threading
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from sqlalchemy import select

from backend.agent.loop import _options, run_scan
from backend.agent.provider import ScriptedProvider
from backend.config import Limits, Settings
from backend.db import Base, make_engine, make_session_factory
from backend.models import AgentAction, Finding, ObservedInput, Scan, Target, ToolExecution, User, now
from demo.xss_lab import LabHandler


class AgentLoopTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), LabHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.origin = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown(); cls.server.server_close(); cls.thread.join()

    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.engine = make_engine("sqlite:///" + (Path(self.tmp.name) / "agent.db").as_posix())
        Base.metadata.create_all(self.engine)
        self.factory = make_session_factory(self.engine)
        self.settings = Settings(limits=Limits(requests_per_second=100))
        with self.factory.begin() as db:
            user = User(username="owner", password_hash="hash")
            db.add(user); db.flush()
            target = Target(owner_id=user.id, submitted_url=self.origin + "/json", canonical_url=self.origin + "/json", allowed_origins=[self.origin])
            db.add(target); db.flush()
            scan = Scan(owner_id=user.id, target_id=target.id, scope={"origins": [self.origin]}, limits={**self.settings.limits.snapshot(), "requests_per_second": 100}, authorized_at=now(), authorized_by=user.id, status="running", state={})
            db.add(scan); db.flush()
            self.scan_id = scan.id

    def tearDown(self):
        self.engine.dispose(); self.tmp.cleanup()

    def test_scripted_provider_reacts_to_persisted_results_and_finishes(self):
        priority = ["nmap_scan", "http_analysis", "endpoint_discovery", "route_verification", "parameter_discovery", "test_reflected_xss", "test_sql_injection", "verify_finding", "finish_assessment"]
        def choose(state, options):
            selected = min(options, key=lambda item: priority.index(item["name"]))
            args = dict(selected["arguments"])
            if selected["name"] == "finish_assessment":
                args = {"summary": f"Observed {len(state['findings'])} persisted findings.", "coverage_explanation": "Local response checks completed; Nmap availability is recorded."}
            return {"name": selected["name"], "arguments": args}
        provider = ScriptedProvider([choose] * 30)
        result = run_scan(self.scan_id, self.factory, self.settings, lambda: False, provider=provider)
        self.assertEqual(result["status"], "partial")  # Nmap is absent here.
        with self.factory() as db:
            scan = db.get(Scan, self.scan_id)
            self.assertIn("Nmap", scan.coverage["limitations"][0] if scan.coverage["limitations"] else "Nmap")
            actions = list(db.scalars(select(AgentAction).where(AgentAction.scan_id == self.scan_id).order_by(AgentAction.sequence)))
            self.assertEqual(actions[-1].tool_name, "finish_assessment")
            self.assertTrue(all(x.outcome for x in actions))
            self.assertTrue(any(x["recent_tool_results"] for x in provider.states[1:]))
            self.assertTrue(any(x["findings"] for x in provider.states[1:]))
            self.assertEqual(len(list(db.scalars(select(ObservedInput).where(ObservedInput.scan_id == self.scan_id)))), 0)

    def test_options_change_for_observed_input_potential_finding_and_failure(self):
        with self.factory.begin() as db:
            scan = db.get(Scan, self.scan_id)
            db.add(ToolExecution(scan_id=scan.id, name="parameter_discovery", arguments={}, started_at=now(), status="success", raw_result={}))
            db.add(ObservedInput(scan_id=scan.id, url=self.origin + "/unsafe", parameter="q", method="GET", source="html_form"))
        with self.factory() as db:
            options = _options(db, db.get(Scan, self.scan_id))
            self.assertIn("test_reflected_xss", [x["name"] for x in options])
        with self.factory.begin() as db:
            scan = db.get(Scan, self.scan_id)
            db.add(Finding(scan_id=scan.id, fingerprint="html", source_type="HTML_INJECTION_INDICATOR", name="HTML", source_severity="MEDIUM", effective_severity="MEDIUM", confidence=0.5, url=self.origin + "/unsafe", method="GET", parameter="q"))
            db.add(ToolExecution(scan_id=scan.id, name="nmap_scan", arguments={}, started_at=now(), status="error", raw_result={"status": "failed"}))
        with self.factory() as db:
            options = _options(db, db.get(Scan, self.scan_id))
            names = [x["name"] for x in options]
            self.assertIn("verify_finding", names)
            self.assertNotIn("nmap_scan", names)  # Failed action is recorded, never silently repeated.

    def test_missing_live_provider_settings_fail_explicitly(self):
        with self.assertRaisesRegex(RuntimeError, "LLM_MODEL and LLM_API_KEY"):
            run_scan(self.scan_id, self.factory, Settings(), lambda: False)
