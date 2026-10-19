"""Authenticated API and lifespan-owned serial assessment worker."""

from contextlib import asynccontextmanager
from datetime import timezone
import threading
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.auth import authenticate, resolve_token, revoke_token
from backend.config import Settings, canonical_url, origin
from backend.db import SessionLocal
from backend.models import AgentAction, Endpoint, Evidence, Finding, ObservedInput, Report, Scan, Target, ToolExecution, User, Verification, now
from backend.schemas import ActionView, ErrorEnvelope, FindingView, LoginRequest, LoginView, PageView, ReportView, ScanCreate, ScanView, TargetCreate, TargetView
from backend.services.jobs import ScanWorker, request_cancel
from backend.services.reporting import generate_report, report_path


def fail(status, code, message):
    raise HTTPException(status_code=status, detail={"code": code, "message": message})


def stamp(value):
    if value is None:
        return None
    return (value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value).isoformat()


def page(items, total, limit, offset):
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def target_data(item):
    return {"schema_version": 1, "id": item.id, "submitted_url": item.submitted_url, "canonical_url": item.canonical_url,
            "allowed_origins": item.allowed_origins, "tls_profile": item.tls_profile, "created_at": stamp(item.created_at)}


def scan_data(db, item):
    counts = {name: db.scalar(select(func.count(model.id)).where(model.scan_id == item.id)) or 0 for name, model in
              (("findings", Finding), ("actions", AgentAction), ("endpoints", Endpoint))}
    return {"schema_version": 1, "id": item.id, "target_id": item.target_id, "status": item.status, "stage": item.stage,
            "created_at": stamp(item.created_at), "started_at": stamp(item.started_at), "finished_at": stamp(item.finished_at),
            "finish_reason": item.finish_reason, "cancel_requested": item.cancel_requested, "authorized_at": stamp(item.authorized_at),
            "scope": item.scope, "limits": item.limits, "coverage": item.coverage, "counts": counts,
            "requests_used": item.state.get("requests_used", 0), "state_version": item.state_version,
            "security_score": item.score, "overall_risk": item.overall_risk, "provisional": item.provisional}


def finding_data(item):
    return {"schema_version": 1, "id": item.id, "scan_id": item.scan_id, "source_id": item.source_id, "type": item.source_type,
            "name": item.name, "severity": item.effective_severity, "source_severity": item.source_severity, "confidence": item.confidence,
            "verified_classification": item.verified_classification, "url": item.url, "method": item.method, "parameter": item.parameter,
            "description": item.description, "recommendation": item.recommendation, "status": item.status,
            "review_required": item.review_required, "evidence_ids": item.evidence_ids, "created_at": stamp(item.created_at)}


def report_meta(item, scan):
    return {"schema_version": 1, "id": item.id, "scan_id": item.scan_id, "generated_at": stamp(item.generated_at),
            "state_version": item.state_version, "format": item.format, "summary": item.summary,
            "stale": item.state_version != scan.state_version, "download_url": f"/api/reports/{item.id}/download"}


def create_app(settings=None, factory=None, worker_runner=None):
    settings, factory = settings or Settings.from_env(), factory or SessionLocal

    @asynccontextmanager
    async def lifespan(application):
        worker = ScanWorker(factory, settings, worker_runner)
        application.state.worker = worker
        worker.start()
        try:
            yield
        finally:
            worker.stop()

    app = FastAPI(title="WebGuard AI API", version="1.0.0", description="Authorized local security assessments; run with one API worker process", lifespan=lifespan,
                  responses={401: {"model": ErrorEnvelope, "description": "Bearer session required"}, 404: {"model": ErrorEnvelope, "description": "Resource absent or unowned"},
                             422: {"model": ErrorEnvelope, "description": "Invalid input or scope"}, 409: {"model": ErrorEnvelope, "description": "Incompatible scan state"}})
    app.state.factory, app.state.settings = factory, settings
    app.state.scan_creation_lock = threading.Lock()
    app.add_middleware(CORSMiddleware, allow_origins=list(settings.frontend_origins), allow_credentials=False,
                       allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type"])

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_request, exc):
        detail = exc.detail if isinstance(exc.detail, dict) else {"code": "http_error", "message": str(exc.detail)}
        return JSONResponse(status_code=exc.status_code, content={"error": detail})

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request, exc):
        fields = [{"field": ".".join(map(str, error["loc"])), "type": error["type"]} for error in exc.errors()]
        return JSONResponse(status_code=422, content={"error": {"code": "invalid_input", "message": "Request validation failed", "details": fields}})

    def db_session(request: Request):
        with request.app.state.factory() as db:
            yield db

    def user_session(authorization: str | None = Header(default=None), db: Session = Depends(db_session)):
        if not authorization or not authorization.startswith("Bearer "):
            fail(401, "not_authenticated", "A valid bearer session is required")
        user = resolve_token(db, authorization[7:])
        if user is None:
            fail(401, "not_authenticated", "A valid bearer session is required")
        return user

    def owned(db, model, resource_id, user):
        item = db.get(model, str(resource_id))
        if item is None or (item.owner_id if model in {Target, Scan} else db.get(Scan, item.scan_id).owner_id) != user.id:
            fail(404, "not_found", "Resource not found")
        return item

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.post("/api/auth/login", response_model=LoginView)
    def login(payload: LoginRequest):
        session, error = authenticate(factory, payload.username, payload.password)
        if error:
            fail(429 if error == "locked" else 401, "login_locked" if error == "locked" else "invalid_credentials", "Invalid credentials or temporary login lock")
        return session

    @app.post("/api/auth/logout")
    def logout(authorization: str = Header(), _user: User = Depends(user_session)):
        revoke_token(factory, authorization[7:])
        return {"status": "logged_out"}

    @app.get("/api/auth/me")
    def me(user: User = Depends(user_session)):
        return {"id": user.id, "username": user.username}

    @app.post("/api/targets", status_code=201, response_model=TargetView)
    def create_target(payload: TargetCreate, user: User = Depends(user_session)):
        try:
            canonical = canonical_url(payload.url)
            primary = origin(canonical)
            requested = [origin(value) for value in payload.allowed_origins]
            if any(value != origin(value) for value in payload.allowed_origins):
                raise ValueError("Additional origins must be exact URLs without paths or queries")
            if any(value not in settings.allowed_https_origins and value != primary for value in requested):
                raise ValueError("Additional HTTPS origins must be configured on the server")
        except ValueError as exc:
            fail(422, "invalid_scope", str(exc))
        with factory.begin() as db:
            item = Target(owner_id=user.id, submitted_url=payload.url, canonical_url=canonical, allowed_origins=list(dict.fromkeys([primary, *requested])))
            db.add(item); db.flush()
            return target_data(item)

    @app.get("/api/targets", response_model=PageView[TargetView])
    def list_targets(limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(user_session), db: Session = Depends(db_session)):
        total = db.scalar(select(func.count(Target.id)).where(Target.owner_id == user.id)) or 0
        items = db.scalars(select(Target).where(Target.owner_id == user.id).order_by(Target.created_at.desc(), Target.id).offset(offset).limit(limit)).all()
        return page([target_data(item) for item in items], total, limit, offset)

    @app.get("/api/targets/{target_id}", response_model=TargetView)
    def get_target(target_id: UUID, user: User = Depends(user_session), db: Session = Depends(db_session)):
        return target_data(owned(db, Target, target_id, user))

    @app.post("/api/scans", status_code=202, response_model=ScanView)
    def create_scan(payload: ScanCreate, user: User = Depends(user_session), db: Session = Depends(db_session)):
        if not payload.authorized:
            fail(403, "authorization_required", "Confirm authorization for each scan")
        target = owned(db, Target, payload.target_id, user)
        with app.state.scan_creation_lock:
            if db.scalar(select(func.count(Scan.id)).where(Scan.status.in_(["queued", "running"]))):
                fail(409, "scan_active", "Only one active scan is supported")
            scan = Scan(owner_id=user.id, target_id=target.id,
                        scope={"url": target.canonical_url, "origins": list(target.allowed_origins), "tls_profile": target.tls_profile},
                        limits=settings.limits.snapshot(), authorized_at=now(), authorized_by=user.id, status="queued", stage="queued", state={}, coverage={})
            db.add(scan); db.commit(); db.refresh(scan)
        app.state.worker.notify()
        return scan_data(db, scan)

    @app.get("/api/scans", response_model=PageView[ScanView])
    def list_scans(limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(user_session), db: Session = Depends(db_session)):
        total = db.scalar(select(func.count(Scan.id)).where(Scan.owner_id == user.id)) or 0
        items = db.scalars(select(Scan).where(Scan.owner_id == user.id).order_by(Scan.created_at.desc(), Scan.id).offset(offset).limit(limit)).all()
        return page([scan_data(db, item) for item in items], total, limit, offset)

    @app.get("/api/scans/{scan_id}", response_model=ScanView)
    def get_scan(scan_id: UUID, user: User = Depends(user_session), db: Session = Depends(db_session)):
        return scan_data(db, owned(db, Scan, scan_id, user))

    @app.post("/api/scans/{scan_id}/cancel", response_model=ScanView)
    def cancel_scan(scan_id: UUID, user: User = Depends(user_session), db: Session = Depends(db_session)):
        scan = owned(db, Scan, scan_id, user)
        request_cancel(factory, scan.id)
        db.expire_all()
        return scan_data(db, owned(db, Scan, scan_id, user))

    @app.get("/api/scans/{scan_id}/endpoints", response_model=PageView[dict])
    def list_endpoints(scan_id: UUID, limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(user_session), db: Session = Depends(db_session)):
        scan = owned(db, Scan, scan_id, user)
        total = db.scalar(select(func.count(Endpoint.id)).where(Endpoint.scan_id == scan.id)) or 0
        endpoints = db.scalars(select(Endpoint).where(Endpoint.scan_id == scan.id).order_by(Endpoint.id).offset(offset).limit(limit)).all()
        input_total = db.scalar(select(func.count(ObservedInput.id)).where(ObservedInput.scan_id == scan.id)) or 0
        inputs = db.scalars(select(ObservedInput).where(ObservedInput.scan_id == scan.id).order_by(ObservedInput.id).offset(offset).limit(limit)).all()
        return {**page([{"id": x.id, "url": x.url, "method": x.method, "source": x.source, "status_code": x.status_code, "details": x.details} for x in endpoints], total, limit, offset),
                "inputs": page([{"id": x.id, "url": x.url, "parameter": x.parameter, "method": x.method, "source": x.source, "skip_reason": x.skip_reason} for x in inputs], input_total, limit, offset)}

    @app.get("/api/scans/{scan_id}/findings", response_model=PageView[FindingView])
    def list_findings(scan_id: UUID, severity: str | None = None, status: str | None = None, type: str | None = None,
                      limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(user_session), db: Session = Depends(db_session)):
        scan = owned(db, Scan, scan_id, user)
        query = select(Finding).where(Finding.scan_id == scan.id)
        if severity: query = query.where(Finding.effective_severity == severity)
        if status: query = query.where(Finding.status == status)
        if type: query = query.where(Finding.source_type == type)
        total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
        items = db.scalars(query.order_by(Finding.created_at.desc(), Finding.id).offset(offset).limit(limit)).all()
        return page([finding_data(item) for item in items], total, limit, offset)

    @app.get("/api/findings/{finding_id}", response_model=FindingView)
    def get_finding(finding_id: UUID, user: User = Depends(user_session), db: Session = Depends(db_session)):
        finding = owned(db, Finding, finding_id, user)
        evidence = [x for x in (db.get(Evidence, evidence_id) for evidence_id in finding.evidence_ids) if x]
        history = db.scalars(select(Verification).where(Verification.finding_id == finding.id).order_by(Verification.attempt)).all()
        for item in history:
            evidence.extend(x for x in (db.get(Evidence, evidence_id) for evidence_id in item.evidence_ids) if x and x.id not in {y.id for y in evidence})
        action_ids = set()
        for item in evidence:
            execution = db.get(ToolExecution, item.tool_execution_id) if item.tool_execution_id else None
            if execution and execution.action_id:
                action_ids.add(execution.action_id)
        related = [db.get(AgentAction, action_id) for action_id in action_ids]
        return {**finding_data(finding), "evidence": [{"id": x.id, "source_tool": x.source_tool, "content": x.content, "redactions": x.redactions} for x in evidence],
                "related_actions": [{"id": x.id, "sequence": x.sequence, "tool_name": x.tool_name, "rationale": x.rationale, "outcome": x.outcome} for x in related if x],
                "verification_history": [{"id": x.id, "attempt": x.attempt, "tool_status": x.tool_status, "outcome": x.outcome, "previous_status": x.previous_status,
                                          "proposed_status": x.proposed_status, "applied_status": x.applied_status, "reason": x.decision_reason,
                                          "evidence_ids": x.evidence_ids, "created_at": stamp(x.created_at)} for x in history]}

    @app.get("/api/scans/{scan_id}/actions", response_model=PageView[ActionView])
    def list_actions(scan_id: UUID, after_sequence: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(user_session), db: Session = Depends(db_session)):
        scan = owned(db, Scan, scan_id, user)
        query = select(AgentAction).where(AgentAction.scan_id == scan.id, AgentAction.sequence > after_sequence)
        total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
        items = db.scalars(query.order_by(AgentAction.sequence).offset(offset).limit(limit)).all()
        latest = db.scalar(select(func.max(AgentAction.sequence)).where(AgentAction.scan_id == scan.id)) or 0
        return {**page([{"id": x.id, "sequence": x.sequence, "observation": x.observation, "rationale": x.rationale,
                        "tool_name": x.tool_name, "arguments": x.arguments, "outcome": x.outcome, "next_summary": x.next_summary,
                        "execution_mode": x.execution_mode, "provider_usage": x.provider_usage, "provider_latency_ms": x.provider_latency_ms,
                        "started_at": stamp(x.started_at), "ended_at": stamp(x.ended_at)} for x in items], total, limit, offset),
                "latest_sequence": latest, "scan_status": scan.status}

    @app.get("/api/dashboard")
    def dashboard(user: User = Depends(user_session), db: Session = Depends(db_session)):
        scans = db.scalars(select(Scan).where(Scan.owner_id == user.id).order_by(Scan.created_at.desc())).all()
        scan_ids = [x.id for x in scans]
        findings = db.scalars(select(Finding).where(Finding.scan_id.in_(scan_ids))).all() if scan_ids else []
        counts = {severity: sum(x.effective_severity == severity and x.status in {"potential", "confirmed", "needs_review"} for x in findings) for severity in ("CRITICAL", "HIGH", "MEDIUM", "LOW")}
        scores = [x.score for x in scans if x.status == "completed" and x.score is not None]
        return {"scan_totals": {status: sum(x.status == status for x in scans) for status in ("queued", "running", "completed", "partial", "failed", "cancelled")},
                "actionable_findings_by_severity": counts, "average_completed_scan_score": round(sum(scores)/len(scores), 1) if scores else None,
                "recent_scans": [scan_data(db, x) for x in scans[:5]], "aggregation_scope": "Current user's scans; average includes completed scans with a score"}

    @app.post("/api/scans/{scan_id}/reports", status_code=201, response_model=ReportView)
    def create_report(scan_id: UUID, user: User = Depends(user_session), db: Session = Depends(db_session)):
        scan = owned(db, Scan, scan_id, user)
        if scan.status not in {"completed", "partial", "failed", "cancelled"}:
            fail(409, "scan_not_terminal", "Report generation requires a terminal scan")
        try:
            report_id = generate_report(factory, settings, scan.id)
        except ValueError as exc:
            fail(409, "report_unavailable", str(exc))
        except RuntimeError:
            fail(409, "report_changed", "Scan changed during report generation; retry")
        db.expire_all()
        return report_meta(db.get(Report, report_id), owned(db, Scan, scan_id, user))

    @app.get("/api/scans/{scan_id}/reports", response_model=PageView[ReportView])
    def list_reports(scan_id: UUID, limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0), user: User = Depends(user_session), db: Session = Depends(db_session)):
        scan = owned(db, Scan, scan_id, user)
        total = db.scalar(select(func.count(Report.id)).where(Report.scan_id == scan.id)) or 0
        items = db.scalars(select(Report).where(Report.scan_id == scan.id).order_by(Report.generated_at.desc(), Report.id).offset(offset).limit(limit)).all()
        return page([report_meta(item, scan) for item in items], total, limit, offset)

    @app.get("/api/reports/{report_id}/download")
    def download_report(report_id: UUID, user: User = Depends(user_session), db: Session = Depends(db_session)):
        report = db.get(Report, str(report_id))
        if report is None:
            fail(404, "not_found", "Report not found")
        owned(db, Scan, report.scan_id, user)
        try:
            path = report_path(settings, report)
        except ValueError:
            fail(404, "not_found", "Report not found")
        if not path.is_file():
            fail(404, "artifact_missing", "Report artifact is missing")
        return FileResponse(path, media_type="text/html; charset=utf-8", filename=path.name,
                            headers={"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'", "X-Content-Type-Options": "nosniff"})

    return app


app = create_app()
