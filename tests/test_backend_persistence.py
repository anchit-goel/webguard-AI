"""Persistence and exact-scope regressions for the backend contracts."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from sqlalchemy.exc import IntegrityError

from backend.config import canonical_url, origin
from backend.db import Base, make_engine, make_session_factory
from backend.models import Evidence, Finding, Scan, Target, User, now
from tools.scope import same_origin


class PersistenceTests(unittest.TestCase):
    def test_two_scans_keep_distinct_findings_and_structured_evidence(self):
        with TemporaryDirectory() as directory:
            engine = make_engine("sqlite:///" + (Path(directory) / "app.db").as_posix())
            Base.metadata.create_all(engine)
            factory = make_session_factory(engine)
            with factory.begin() as db:
                user = User(username="analyst", password_hash="test-hash")
                db.add(user)
                db.flush()
                target = Target(owner_id=user.id, submitted_url="http://localhost:3001/unsafe?q=x", canonical_url=canonical_url("http://localhost:3001/unsafe?q=x"), allowed_origins=["http://127.0.0.1:3001"])
                db.add(target)
                db.flush()
                ids = []
                for _ in range(2):
                    scan = Scan(owner_id=user.id, target_id=target.id, scope={"origins": target.allowed_origins}, limits={"requests": 300}, authorized_at=now(), authorized_by=user.id)
                    db.add(scan)
                    db.flush()
                    finding = Finding(scan_id=scan.id, fingerprint="same-fingerprint", source_type="HTML_INJECTION_INDICATOR", name="HTML reflection", source_severity="MEDIUM", effective_severity="MEDIUM", confidence=0.5, url=target.canonical_url, method="GET", parameter="q")
                    db.add(finding)
                    db.flush()
                    evidence = Evidence(scan_id=scan.id, finding_id=finding.id, source_tool="test_reflected_xss", content={"request": {"url": target.canonical_url}, "body": "<script>example</script>"}, redactions=["cookie"])
                    db.add(evidence)
                    db.flush()
                    ids.append((scan.id, finding.id, evidence.id))
            with factory() as db:
                self.assertNotEqual(ids[0][1], ids[1][1])
                for scan_id, finding_id, evidence_id in ids:
                    self.assertEqual(db.get(Finding, finding_id).scan_id, scan_id)
                    self.assertEqual(db.get(Evidence, evidence_id).content["request"]["url"], "http://127.0.0.1:3001/unsafe?q=x")
            with self.assertRaises(IntegrityError):
                with factory.begin() as other:
                    other.add(Evidence(scan_id="missing", source_tool="test", content={}))
            engine.dispose()

    def test_canonical_scope_rejects_external_and_malformed_urls(self):
        self.assertEqual(origin("http://localhost:3001/path?x=1#fragment"), "http://127.0.0.1:3001")
        self.assertTrue(same_origin("http://localhost/path", "http://127.0.0.1:80/other"))
        for value in ("http://evil.example", "http://[::1]:3001/", "http://user@localhost:3001/", "http://localhost:bad/", "file:///tmp/x", "http://localhost:3001/?session=secret"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                canonical_url(value)


if __name__ == "__main__":
    unittest.main()
