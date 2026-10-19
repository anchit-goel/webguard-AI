from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from fastapi.testclient import TestClient

from backend.auth import provision_user
from backend.config import Settings
from backend.db import Base, make_engine, make_session_factory
from backend.main import create_app
from backend.models import Evidence, Finding, Scan, Target, ToolExecution, User, now
from backend.services.scoring import refresh_scan_score


class ReportingTests(unittest.TestCase):
    def test_saved_report_escapes_evidence_matches_api_and_becomes_stale(self):
        with TemporaryDirectory() as directory:
            path = Path(directory)
            engine = make_engine("sqlite:///" + (path / "reports.db").as_posix())
            Base.metadata.create_all(engine)
            factory = make_session_factory(engine)
            provision_user(factory, "alice", "correct horse battery staple")
            provision_user(factory, "bob", "another correct horse battery staple")
            with factory.begin() as db:
                user = db.query(User).filter_by(username="alice").one()
                target = Target(owner_id=user.id, submitted_url="http://localhost:3001/unsafe", canonical_url="http://127.0.0.1:3001/unsafe", allowed_origins=["http://127.0.0.1:3001"])
                db.add(target); db.flush()
                scan = Scan(owner_id=user.id, target_id=target.id, scope={"url": target.canonical_url, "origins": target.allowed_origins}, limits={"requests": 300}, authorized_at=now(), authorized_by=user.id,
                            status="completed", stage="completed", finished_at=now(), coverage={"limitations": []}, state={"agent_summary": "Observed local HTML reflection"}, state_version=3)
                db.add(scan); db.flush()
                db.add(ToolExecution(scan_id=scan.id, name="http_analysis", arguments={}, started_at=now(), status="success", raw_result={"status": "success"}))
                finding = Finding(scan_id=scan.id, fingerprint="hostile", source_type="HTML_INJECTION_INDICATOR", name="<script>alert(1)</script>", source_severity="MEDIUM", effective_severity="HIGH", confidence=0.5,
                                  verified_classification="REFLECTED_XSS", url=target.canonical_url, method="GET", parameter="q", status="confirmed", review_required=False,
                                  description="<img src=x onerror=alert(1)>", recommendation="Encode reflected input")
                db.add(finding); db.flush()
                evidence = Evidence(scan_id=scan.id, finding_id=finding.id, source_tool="test_reflected_xss", content={"body": "<script>alert('x')</script>"}, redactions=[])
                db.add(evidence); db.flush()
                finding.evidence_ids = [evidence.id]
                refresh_scan_score(db, scan)
                scan_id = scan.id
            settings = Settings(report_dir=path / "artifacts")
            app = create_app(settings, factory, lambda *_: {"status": "completed"})
            try:
                with TestClient(app) as client:
                    def token(name, password):
                        return {"Authorization": "Bearer " + client.post("/api/auth/login", json={"username": name, "password": password}).json()["access_token"]}
                    alice = token("alice", "correct horse battery staple")
                    bob = token("bob", "another correct horse battery staple")
                    api_scan = client.get(f"/api/scans/{scan_id}", headers=alice).json()
                    report = client.post(f"/api/scans/{scan_id}/reports", headers=alice)
                    self.assertEqual(report.status_code, 201, report.text)
                    report_id = report.json()["id"]
                    self.assertEqual(report.json()["summary"]["security_score"], api_scan["security_score"])
                    self.assertEqual(client.post(f"/api/scans/{scan_id}/reports", headers=alice).json()["id"], report_id)
                    self.assertEqual(client.get(f"/api/reports/{report_id}/download", headers=bob).status_code, 404)
                    download = client.get(f"/api/reports/{report_id}/download", headers=alice)
                    self.assertEqual(download.status_code, 200)
                    self.assertIn("&lt;script&gt;alert", download.text)
                    self.assertNotIn("<script>alert", download.text)
                    self.assertIn(str(api_scan["security_score"]), download.text)
                    with factory.begin() as db:
                        scan = db.get(Scan, scan_id)
                        scan.state_version += 1
                    history = client.get(f"/api/scans/{scan_id}/reports", headers=alice).json()
                    self.assertTrue(history["items"][0]["stale"])
            finally:
                engine.dispose()
