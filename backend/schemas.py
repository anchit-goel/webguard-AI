"""Shared domain values and stable API schemas."""

from enum import Enum
from datetime import datetime
from typing import Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


SCHEMA_VERSION = 1


class ScanStatus(str, Enum):
    queued = "queued"
    running = "running"
    completed = "completed"
    partial = "partial"
    failed = "failed"
    cancelled = "cancelled"


class ToolStatus(str, Enum):
    success = "success"
    partial = "partial"
    error = "error"
    blocked = "blocked"
    skipped = "skipped"
    unsupported = "unsupported"
    unavailable = "unavailable"


class Severity(str, Enum):
    critical = "CRITICAL"
    high = "HIGH"
    medium = "MEDIUM"
    low = "LOW"
    info = "INFO"


class FindingStatus(str, Enum):
    potential = "potential"
    confirmed = "confirmed"
    false_positive = "false_positive"
    informational = "informational"
    needs_review = "needs_review"


class VerificationOutcome(str, Enum):
    reproduced = "reproduced"
    not_reproduced = "not_reproduced"
    confirmed = "confirmed"
    not_run = "not_run"


class TargetCreate(BaseModel):
    url: str
    allowed_origins: list[str] = Field(default_factory=list, max_length=10)
    model_config = ConfigDict(json_schema_extra={"examples": [{"url": "http://localhost:3001/", "allowed_origins": []}]})


class ScanCreate(BaseModel):
    target_id: UUID
    authorized: bool
    model_config = ConfigDict(json_schema_extra={"examples": [{"target_id": "00000000-0000-4000-8000-000000000001", "authorized": True}]})


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1)
    model_config = ConfigDict(json_schema_extra={"examples": [{"username": "analyst", "password": "your provisioned password"}]})


class PageParams(BaseModel):
    limit: int = Field(default=50, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class ApiView(BaseModel):
    model_config = ConfigDict(extra="allow")


class TargetView(ApiView):
    schema_version: int
    id: UUID
    submitted_url: str
    canonical_url: str
    allowed_origins: list[str]
    created_at: datetime
    model_config = ConfigDict(extra="allow", json_schema_extra={"examples": [{"schema_version": 1, "id": "00000000-0000-4000-8000-000000000001", "submitted_url": "http://localhost:3001/", "canonical_url": "http://127.0.0.1:3001/", "allowed_origins": ["http://127.0.0.1:3001"], "created_at": "2026-10-19T10:00:00Z"}]})


class ScanView(ApiView):
    schema_version: int
    id: UUID
    target_id: UUID
    status: ScanStatus
    stage: str
    created_at: datetime
    scope: dict
    limits: dict
    coverage: dict
    security_score: float | None
    overall_risk: str
    provisional: bool
    model_config = ConfigDict(extra="allow", json_schema_extra={"examples": [{"schema_version": 1, "id": "00000000-0000-4000-8000-000000000002", "target_id": "00000000-0000-4000-8000-000000000001", "status": "queued", "stage": "queued", "created_at": "2026-10-19T10:01:00Z", "scope": {"url": "http://127.0.0.1:3001/", "origins": ["http://127.0.0.1:3001"]}, "limits": {"requests": 300}, "coverage": {}, "security_score": None, "overall_risk": "UNKNOWN", "provisional": True}]})


class FindingView(ApiView):
    schema_version: int
    id: UUID
    scan_id: UUID
    type: str
    name: str
    severity: Severity
    status: FindingStatus
    url: str
    method: str
    confidence: float = Field(ge=0, le=1)
    model_config = ConfigDict(extra="allow", json_schema_extra={"examples": [{"schema_version": 1, "id": "00000000-0000-4000-8000-000000000003", "scan_id": "00000000-0000-4000-8000-000000000002", "type": "HTML_INJECTION_INDICATOR", "name": "Unescaped HTML reflection", "severity": "MEDIUM", "status": "potential", "url": "http://127.0.0.1:3001/unsafe", "method": "GET", "confidence": 0.5}]})


class ReportView(ApiView):
    schema_version: int
    id: UUID
    scan_id: UUID
    generated_at: datetime
    state_version: int
    format: str
    stale: bool
    summary: dict
    download_url: str
    model_config = ConfigDict(extra="allow", json_schema_extra={"examples": [{"schema_version": 1, "id": "00000000-0000-4000-8000-000000000004", "scan_id": "00000000-0000-4000-8000-000000000002", "generated_at": "2026-10-19T10:05:00Z", "state_version": 12, "format": "html", "stale": False, "summary": {"security_score": 73.0, "overall_risk": "HIGH", "finding_count": 2}, "download_url": "/api/reports/00000000-0000-4000-8000-000000000004/download"}]})


class ActionView(ApiView):
    id: UUID
    sequence: int
    tool_name: str
    arguments: dict
    execution_mode: str
    started_at: datetime
    model_config = ConfigDict(extra="allow", json_schema_extra={"examples": [{"id": "00000000-0000-4000-8000-000000000005", "sequence": 1, "tool_name": "http_analysis", "arguments": {}, "execution_mode": "live", "started_at": "2026-10-19T10:01:00Z"}]})


class LoginView(ApiView):
    access_token: str
    token_type: str
    expires_at: datetime
    user: dict


Item = TypeVar("Item")


class PageView(ApiView, Generic[Item]):
    items: list[Item]
    total: int
    limit: int
    offset: int


class ErrorBody(BaseModel):
    code: str
    message: str
    details: list[dict] | None = None


class ErrorEnvelope(BaseModel):
    error: ErrorBody
