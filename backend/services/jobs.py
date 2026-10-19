"""Durable serial queue. Run one API process/worker in this release."""

import threading

from sqlalchemy import func, select

from backend.models import AgentAction, Evidence, Scan, now
from backend.services.scoring import refresh_scan_score


TERMINAL = {"completed", "partial", "failed", "cancelled"}


def request_cancel(factory, scan_id):
    with factory.begin() as db:
        scan = db.get(Scan, scan_id)
        if scan is None:
            return None
        if scan.status in TERMINAL:
            return scan.status
        scan.cancel_requested = True
        if scan.status == "queued":
            scan.status = "cancelled"
            scan.stage = "cancelled"
            scan.finished_at = now()
            scan.finish_reason = "Cancelled before execution"
            scan.coverage = {"attempted_tools": {}, "limitations": [scan.finish_reason], "requests_used": 0}
            scan.state_version += 1
        return scan.status


def recover_interrupted(factory):
    """Never replay a probe that was active before the process stopped."""
    with factory.begin() as db:
        abandoned = list(db.scalars(select(Scan).where(Scan.status == "running")))
        for scan in abandoned:
            evidence_count = db.scalar(select(func.count(Evidence.id)).where(Evidence.scan_id == scan.id)) or 0
            scan.status = "partial" if evidence_count else "failed"
            scan.stage = "interrupted"
            scan.finish_reason = "Worker interrupted during an active scan; active probe was not replayed"
            coverage = dict(scan.coverage or {})
            coverage["limitations"] = [*(coverage.get("limitations") or []), scan.finish_reason]
            scan.coverage = coverage
            scan.finished_at = now()
            scan.provisional = True
            scan.state_version += 1
            for action in db.scalars(select(AgentAction).where(AgentAction.scan_id == scan.id, AgentAction.outcome.is_(None))):
                action.outcome = "interrupted"
                action.ended_at = now()
        return len(abandoned)


class ScanWorker:
    def __init__(self, factory, settings, runner=None):
        self.factory = factory
        self.settings = settings
        self.runner = runner
        self._stop = threading.Event()
        self._wake = threading.Event()
        self._thread = None

    def start(self):
        recover_interrupted(self.factory)
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="webguard-scan-worker", daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()
        self._wake.set()
        if self._thread:
            self._thread.join(timeout=2)

    def notify(self):
        self._wake.set()

    def _run(self):
        while not self._stop.is_set():
            if not self.run_once():
                self._wake.wait(1)
                self._wake.clear()

    def run_once(self):
        with self.factory.begin() as db:
            scan = db.scalar(select(Scan).where(Scan.status == "queued").order_by(Scan.created_at, Scan.id).limit(1))
            if scan is None:
                return False
            scan.status = "running"
            scan.stage = "starting"
            scan.started_at = now()
            scan.state_version += 1
            scan_id = scan.id
        def should_cancel():
            with self.factory() as db:
                current = db.get(Scan, scan_id)
                return self._stop.is_set() or bool(current and current.cancel_requested)
        try:
            if self.runner is None:
                from backend.agent.loop import run_scan
                result = run_scan(scan_id, self.factory, self.settings, should_cancel)
            else:
                result = self.runner(scan_id, self.factory, self.settings, should_cancel)
            if not isinstance(result, dict) or result.get("status") not in TERMINAL:
                raise RuntimeError("Scan runner did not return a terminal status")
            status, reason = result["status"], result.get("finish_reason")
        except Exception as exc:
            with self.factory() as db:
                evidence_count = db.scalar(select(func.count(Evidence.id)).where(Evidence.scan_id == scan_id)) or 0
            status = "partial" if evidence_count else "failed"
            detail = str(exc) if isinstance(exc, RuntimeError) and ("LLM_MODEL and LLM_API_KEY" in str(exc) or "Unsupported LLM_PROVIDER" in str(exc)) else type(exc).__name__
            reason = f"Worker error: {detail}"
        with self.factory.begin() as db:
            current = db.get(Scan, scan_id)
            evidence_count = db.scalar(select(func.count(Evidence.id)).where(Evidence.scan_id == scan_id)) or 0
            if status == "partial" and not evidence_count:
                status = "failed"
            if current.cancel_requested and status not in {"completed", "cancelled"}:
                status = "cancelled"
                reason = "Cancelled after current bounded operation"
            current.status = status
            current.stage = status
            current.finish_reason = reason
            current.finished_at = now()
            current.provisional = status != "completed"
            from backend.agent.loop import _coverage
            coverage = _coverage(db, current)
            if status != "completed" and reason:
                coverage["limitations"].append(reason)
            current.coverage = coverage
            current.state_version += 1
            refresh_scan_score(db, current)
        return True
