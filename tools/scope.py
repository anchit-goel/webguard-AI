"""Shared local-only scope and request pacing for the academic demo."""

import ipaddress
import time
from contextlib import contextmanager
from contextvars import ContextVar
from urllib.parse import urlparse

import requests

from backend.config import origin


REQUEST_DELAY_SECONDS = 0.1
_active_policy = ContextVar("webguard_scope_policy", default=None)


class ScopeViolation(RuntimeError):
    pass


class BudgetExceeded(RuntimeError):
    pass


class RequestPolicy:
    def __init__(self, allowed_origins, max_requests=300, requests_per_second=5, deadline=None, cancelled=None):
        self.allowed_origins = frozenset(allowed_origins)
        self.max_requests = max_requests
        self.requests_per_second = requests_per_second
        self.deadline = deadline
        self.cancelled = cancelled or (lambda: False)
        self.used = 0
        self.last_request = 0.0

    def check(self, url):
        try:
            allowed = origin(url) in self.allowed_origins
        except (ValueError, TypeError):
            allowed = False
        if not allowed:
            raise ScopeViolation("Request destination is outside the authorized origins")
        if self.cancelled():
            raise BudgetExceeded("Scan cancellation requested")
        if self.deadline is not None and time.monotonic() >= self.deadline:
            raise BudgetExceeded("Scan deadline reached")
        if self.used >= self.max_requests:
            raise BudgetExceeded("HTTP/browser request budget exhausted")

    def before_request(self, url):
        self.check(url)
        delay = max(0.0, 1 / self.requests_per_second - (time.monotonic() - self.last_request))
        if delay:
            time.sleep(delay)
        self.check(url)
        self.used += 1
        self.last_request = time.monotonic()


@contextmanager
def use_policy(policy):
    token = _active_policy.set(policy)
    try:
        yield policy
    finally:
        _active_policy.reset(token)


def active_policy():
    return _active_policy.get()


def is_local_url(url):
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        if parsed.hostname.lower() == "localhost":
            return True
        return ipaddress.ip_address(parsed.hostname).is_loopback
    except ValueError:
        return False


def require_local_url(url):
    if not is_local_url(url):
        raise ValueError("Only localhost or loopback HTTP/HTTPS targets are allowed.")


def same_origin(first, second):
    try:
        return origin(first) == origin(second)
    except (ValueError, TypeError):
        return False


def paced_request(request, *args, **kwargs):
    """Make one scoped, counted, non-redirecting request without environment proxies."""
    if not args:
        raise ValueError("Request URL is required")
    url = args[0]
    policy = active_policy()
    if policy is not None:
        policy.before_request(url)
    elif not is_local_url(url):
        raise ScopeViolation("Only local HTTP/HTTPS requests are allowed")
    kwargs["allow_redirects"] = False
    kwargs.setdefault("timeout", 10)
    session = getattr(request, "__self__", None)
    created_session = False
    if session is not None:
        session.trust_env = False
    elif getattr(request, "__module__", "") == "requests.api" and request in (requests.get, requests.options):
        session = requests.Session()
        session.trust_env = False
        request = session.get if request == requests.get else session.options
        created_session = True
    try:
        return request(*args, **kwargs)
    finally:
        if policy is None:
            time.sleep(REQUEST_DELAY_SECONDS)
        if created_session:
            session.close()
