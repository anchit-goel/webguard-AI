from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import time
import unittest

from fastapi.testclient import TestClient

from backend.auth import provision_user
from backend.config import Settings
from backend.db import Base, make_engine, make_session_factory
from backend.main import create_app


class ApiAuthTests(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.engine = make_engine("sqlite:///" + (Path(self.tmp.name) / "api.db").as_posix())
        Base.metadata.create_all(self.engine)
        self.factory = make_session_factory(self.engine)
        provision_user(self.factory, "alice", "correct horse battery staple")
        provision_user(self.factory, "bob", "another correct horse battery staple")
        self.started = threading.Event()
        self.release = threading.Event()
        def runner(_scan_id, _factory, _settings, cancelled):
            self.started.set()
            self.release.wait(4)
            return {"status": "cancelled" if cancelled() else "completed", "finish_reason": "Test runner finished"}
        self.client_context = TestClient(create_app(Settings(), self.factory, runner))
        self.client = self.client_context.__enter__()

    def tearDown(self):
        self.release.set()
        self.client_context.__exit__(None, None, None)
        self.engine.dispose(); self.tmp.cleanup()

    def auth(self, username, password):
        response = self.client.post("/api/auth/login", json={"username": username, "password": password})
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": "Bearer " + response.json()["access_token"]}

    def test_authorization_ownership_port_and_background_responsiveness(self):
        self.assertEqual(self.client.get("/api/health").status_code, 200)
        self.assertEqual(self.client.get("/api/targets").status_code, 401)
        alice = self.auth("alice", "correct horse battery staple")
        bob = self.auth("bob", "another correct horse battery staple")
        self.assertEqual(self.client.post("/api/targets", headers=alice, json={"url": "http://example.com"}).status_code, 422)
        target = self.client.post("/api/targets", headers=alice, json={"url": "http://localhost:3001/unsafe?q=x"})
        self.assertEqual(target.status_code, 201, target.text)
        target_id = target.json()["id"]
        self.assertEqual(target.json()["canonical_url"], "http://127.0.0.1:3001/unsafe?q=x")
        self.assertEqual(self.client.get(f"/api/targets/{target_id}", headers=bob).status_code, 404)
        self.assertEqual(self.client.post("/api/scans", headers=alice, json={"target_id": target_id, "authorized": False}).status_code, 403)
        scan = self.client.post("/api/scans", headers=alice, json={"target_id": target_id, "authorized": True})
        self.assertEqual(scan.status_code, 202, scan.text)
        scan_id = scan.json()["id"]
        self.assertTrue(self.started.wait(2))
        began = time.monotonic()
        self.assertEqual(self.client.get(f"/api/scans/{scan_id}", headers=alice).status_code, 200)
        self.assertLess(time.monotonic() - began, 1.5)
        self.assertEqual(self.client.get(f"/api/scans/{scan_id}", headers=bob).status_code, 404)
        self.assertEqual(self.client.get(f"/api/scans/{scan_id}/actions", headers=bob).status_code, 404)
        self.assertEqual(self.client.post("/api/scans", headers=bob, json={"target_id": target_id, "authorized": True}).status_code, 404)
        self.assertEqual(self.client.post(f"/api/scans/{scan_id}/cancel", headers=alice).status_code, 200)
        self.release.set()
        for _ in range(30):
            detail = self.client.get(f"/api/scans/{scan_id}", headers=alice).json()
            if detail["status"] == "cancelled":
                break
            time.sleep(0.05)
        self.assertEqual(detail["status"], "cancelled")
        self.assertEqual(self.client.post("/api/nmap-scan", headers=alice, json={"target": "127.0.0.1", "authorized": True}).status_code, 404)
        self.assertEqual(self.client.post("/api/auth/logout", headers=alice).status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me", headers=alice).status_code, 401)

    def test_login_attempts_are_bounded(self):
        for _ in range(5):
            self.assertIn(self.client.post("/api/auth/login", json={"username": "alice", "password": "bad"}).status_code, (401, 429))
        self.assertEqual(self.client.post("/api/auth/login", json={"username": "alice", "password": "correct horse battery staple"}).status_code, 429)
