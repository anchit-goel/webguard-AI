
import socket
import ssl
from datetime import datetime, timezone
from urllib.parse import urlparse
import ipaddress



def analyze_tls(target, ca_file=None):
    """Inspect a local TLS service, optionally trusting an explicit lab CA file."""
    if "://" not in target:
        target = "https://" + target

    try:
        parsed = urlparse(target)
        hostname = parsed.hostname
        port = parsed.port or 443
    except ValueError as exc:
        return {"status": "error", "target": target, "error": str(exc)}

    if parsed.scheme != "https":
        return {"status": "error", "target": target, "error": "TLS target must use HTTPS."}

    if not hostname:
        return {"status": "error", "error": "Invalid target URL"}

    try:
        ip = ipaddress.ip_address(hostname)
        if not ip.is_loopback:
            return {
                "status": "blocked",
                "error": "Only localhost targets are allowed"
            }
    except ValueError:
        if hostname.lower() != "localhost":
            return {
                "status": "blocked",
                "error": "Only localhost targets are allowed"
            }

    try:
        context = ssl.create_default_context(cafile=ca_file)

        with socket.create_connection(
            (hostname, port), timeout=5
        ) as sock:
            with context.wrap_socket(
                sock, server_hostname=hostname
            ) as secure_sock:
                cert = secure_sock.getpeercert()

                expiry_text = cert.get("notAfter")
                expiry = None
                days_remaining = None

                if expiry_text:
                    expiry = datetime.strptime(
                        expiry_text, "%b %d %H:%M:%S %Y %Z"
                    ).replace(tzinfo=timezone.utc)

                    days_remaining = (
                        expiry - datetime.now(timezone.utc)
                    ).days

                return {
                    "status": "success",
                    "target": target,
                    "tls_version": secure_sock.version(),
                    "cipher": secure_sock.cipher()[0],
                    "certificate_verified": True,
                    "trust_source": "custom_ca_file" if ca_file else "system",
                    "certificate": {
                        "subject": cert.get("subject"),
                        "issuer": cert.get("issuer"),
                        "expires_at": expiry_text,
                        "days_remaining": days_remaining,
                        "expired": (
                            days_remaining is not None
                            and days_remaining < 0
                        )
                    }
                }

    
    except ssl.SSLCertVerificationError as exc:
        return {
            "status": "error",
            "target": target,
            "certificate_verified": False,
            "error_type": "certificate_verification_failed",
            "verify_code": exc.verify_code,
            "error": exc.verify_message,
        }

    except ssl.SSLError as exc:
        message = str(exc)

        if "WRONG_VERSION_NUMBER" in message:
            return {
                "status": "not_configured",
                "target": target,
                "error": (
                    "The target did not complete a TLS handshake. "
                    "It may be serving HTTP instead of HTTPS."
                )
            }

        return {
            "status": "error",
            "target": target,
            "error": message
        }

    except (OSError, ValueError) as exc:
        return {
            "status": "error",
            "target": target,
            "error": str(exc)
        }



if __name__ == "__main__":
    print(analyze_tls("https://127.0.0.1:3000"))
