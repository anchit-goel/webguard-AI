"""Shared local-only scope and request pacing for the academic demo."""

import ipaddress
import time
from urllib.parse import urlparse


REQUEST_DELAY_SECONDS = 0.1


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
    left, right = urlparse(first), urlparse(second)
    return (left.scheme, left.netloc) == (right.scheme, right.netloc)


def paced_request(request, *args, **kwargs):
    """Make one bounded, non-redirecting request and briefly pause afterward."""
    kwargs.setdefault("allow_redirects", False)
    try:
        return request(*args, **kwargs)
    finally:
        time.sleep(REQUEST_DELAY_SECONDS)
