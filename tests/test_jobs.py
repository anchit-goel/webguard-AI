from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from backend.config import Settings
from backend.db import Base, make_engine, make_session_factory
from backend.models import Evidence, Scan, Target, User, now
from backend.services.jobs import ScanWorker, recover_interrupted, request_cancel


class JobLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.engine = make_engine("sqlite:///" + (Path(self.tmp.name) / "jobs.db").as_posix())
        Base.metadata.create_all(self.engine)
        self.factory = make_session_factory(self.engine)
        with self.factory.begin() as db:
            user = User(username="owner", password_hash="hash")
            db.add(user); db.flush()
            target = Target(owner_id=user.id, submitted_url="http://localhost:3001/", canonical_url="http://127.0.0.1:3001/", allowed_origins=["http://127.0.0.1:3001"])
            db.add(target); db.flush()
            self.owner_id, self.target_id = user.id, target.id

    def tearDown(self):
        self.engine.dispose()
        self.tmp.cleanup()

    def scan(self, status="queued"):
        with self.factory.begin() as db:
            item = Scan(owner_id=self.owner_id, target_id=self.target_id, scope={"origins": ["http://127.0.0.1:3001"]}, limits={"requests": 300}, authorized_at=now(), authorized_by=self.owner_id, status=status, state={})
            db.add(item); db.flush()
            return item.id

    def test_queued_jobs_execute_serially_and_survive_factory_reload(self):
        first, second = self.scan(), self.scan()
        seen = []
        def runner(scan_id, factory, settings, cancelled):
            seen.append(scan_id)
            self.assertFalse(cancelled())
            with factory() as db:
                self.assertEqual(db.get(Scan, scan_id).status, "running")
            return {"status": "completed", "finish_reason": "Scripted job finished"}
        worker = ScanWorker(self.factory, Settings(), runner)
        self.assertTrue(worker.run_once())
        self.assertTrue(worker.run_once())
        self.assertFalse(worker.run_once())
        self.assertEqual(set(seen), {first, second})
        with make_session_factory(self.engine)() as db:
            self.assertEqual(db.get(Scan, first).status, "completed")
            self.assertEqual(db.get(Scan, second).status, "completed")

    def test_cancelled_queue_is_not_executed(self):
        scan_id = self.scan()
        self.assertEqual(request_cancel(self.factory, scan_id), "cancelled")
        self.assertEqual(request_cancel(self.factory, scan_id), "cancelled")
        worker = ScanWorker(self.factory, Settings(), lambda *_: self.fail("Cancelled job ran"))
        self.assertFalse(worker.run_once())

    def test_recovery_marks_partial_with_evidence_and_failed_without(self):
        partial, failed = self.scan("running"), self.scan("running")
        with self.factory.begin() as db:
            db.add(Evidence(scan_id=partial, source_tool="http_analysis", content={"result": {"status": "success"}}))
        self.assertEqual(recover_interrupted(self.factory), 2)
        with self.factory() as db:
            self.assertEqual(db.get(Scan, partial).status, "partial")
            self.assertEqual(db.get(Scan, failed).status, "failed")
        self.assertEqual(recover_interrupted(self.factory), 0)

    def test_runner_error_preserves_terminal_failure(self):
        scan_id = self.scan()
        def broken(*_):
            raise RuntimeError("test failure")
        ScanWorker(self.factory, Settings(), broken).run_once()
        with self.factory() as db:
            self.assertEqual(db.get(Scan, scan_id).status, "failed")
            self.assertIn("RuntimeError", db.get(Scan, scan_id).finish_reason)

    def test_missing_live_credentials_fail_without_scripted_fallback(self):
        scan_id = self.scan()
        ScanWorker(self.factory, Settings()).run_once()
        with self.factory() as db:
            scan = db.get(Scan, scan_id)
            self.assertEqual(scan.status, "failed")
            self.assertIn("LLM_MODEL and LLM_API_KEY", scan.finish_reason)
            self.assertTrue(scan.coverage["limitations"])
