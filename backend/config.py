"""Server-owned configuration and exact-origin target policy."""

from dataclasses import dataclass, field
import os
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit, urlunsplit

from dotenv import load_dotenv


ROOT = Path(__file__).resolve().parent.parent


def canonical_url(value: str) -> str:
    if not isinstance(value, str) or not value or value != value.strip():
        raise ValueError("A complete HTTP or HTTPS URL is required")
    try:
        parsed = urlsplit(value)
        if parsed.scheme.lower() not in {"http", "https"} or parsed.username or parsed.password:
            raise ValueError("Only HTTP/HTTPS URLs without user information are supported")
        if parsed.hostname not in {"localhost", "127.0.0.1"}:
            raise ValueError("Only localhost and 127.0.0.1 are supported")
        if parsed.hostname != parsed.netloc.split(":", 1)[0].lower():
            raise ValueError("Malformed target host")
        port = parsed.port
        if port is not None and not 1 <= port <= 65535:
            raise ValueError("Invalid target port")
        scheme = parsed.scheme.lower()
        sensitive = ("password", "passwd", "secret", "token", "session", "api_key", "apikey", "authorization", "credential")
        if any(any(word in key.lower() for word in sensitive) for key, _ in parse_qsl(parsed.query, keep_blank_values=True)):
            raise ValueError("Credential or session values are not accepted in target URLs")
        effective = port or (443 if scheme == "https" else 80)
        return urlunsplit((scheme, f"127.0.0.1:{effective}", parsed.path or "/", parsed.query, ""))
    except (ValueError, TypeError) as exc:
        raise ValueError(str(exc) or "Invalid target URL") from exc


def origin(value: str) -> str:
    parsed = urlsplit(canonical_url(value))
    return f"{parsed.scheme}://{parsed.netloc}"


@dataclass(frozen=True)
class Limits:
    discovery_pages: int = 30
    route_checks: int = 20
    inputs: int = 10
    decisions: int = 60
    requests: int = 300
    requests_per_second: int = 5
    browser_attempts: int = 3
    retries: int = 1
    deadline_seconds: int = 600

    def snapshot(self) -> dict:
        return vars(self).copy()


@dataclass(frozen=True)
class Settings:
    database_url: str = f"sqlite:///{(ROOT / 'webguard.db').as_posix()}"
    llm_provider: str = "openai"
    llm_model: str = ""
    llm_api_key: str = ""
    frontend_origins: tuple[str, ...] = ("http://127.0.0.1:5173",)
    allowed_https_origins: tuple[str, ...] = ()
    tls_ca_file: str | None = None
    report_dir: Path = ROOT / "reports"
    limits: Limits = field(default_factory=Limits)

    @classmethod
    def from_env(cls) -> "Settings":
        load_dotenv(ROOT / ".env", override=False)
        def positive(name: str, default: int) -> int:
            value = int(os.getenv(name, str(default)))
            if value < 1:
                raise ValueError(f"{name} must be positive")
            return value

        defaults = Limits()
        limits = Limits(**{
            name: positive("WEBGUARD_" + name.upper(), getattr(defaults, name))
            for name in vars(defaults)
        })
        extra = tuple(filter(None, (x.strip() for x in os.getenv("ALLOWED_HTTPS_ORIGINS", "").split(","))))
        for value in extra:
            if urlsplit(value).scheme != "https" or value != origin(value):
                raise ValueError("ALLOWED_HTTPS_ORIGINS entries must be exact local HTTPS origins")
        frontend = tuple(filter(None, (x.strip() for x in os.getenv("FRONTEND_ORIGINS", "http://127.0.0.1:5173").split(","))))
        if not frontend or any(value == "*" or urlsplit(value).scheme not in {"http", "https"} or not urlsplit(value).netloc for value in frontend):
            raise ValueError("FRONTEND_ORIGINS must list explicit HTTP/HTTPS origins")
        return cls(
            database_url=os.getenv("DATABASE_URL", cls.database_url),
            llm_provider=os.getenv("LLM_PROVIDER", "openai"),
            llm_model=os.getenv("LLM_MODEL", ""),
            llm_api_key=os.getenv("LLM_API_KEY", ""),
            frontend_origins=frontend,
            allowed_https_origins=extra,
            tls_ca_file=os.getenv("TLS_CA_FILE") or None,
            report_dir=Path(os.getenv("REPORT_DIR", str(ROOT / "reports"))),
            limits=limits,
        )

    def require_provider(self) -> None:
        if self.llm_provider in {"local", "heuristic"}:
            return
        if not self.llm_model or not self.llm_api_key:
            raise RuntimeError("Set LLM_MODEL and LLM_API_KEY on the backend before starting a live scan")
