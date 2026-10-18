"""Check the running HTTPS lab with its explicitly trusted CA."""

import json

from demo.tls_certificates import LAB_CERT_DIR, certificate_paths
from tools.tls_analyzer import analyze_tls


if __name__ == "__main__":
    ca_path, _, _ = certificate_paths(LAB_CERT_DIR)
    if not ca_path.exists():
        raise SystemExit("Start the HTTPS lab first: python -m demo.https_lab")
    result = analyze_tls("https://127.0.0.1:3443", ca_file=str(ca_path))
    print(json.dumps(result, indent=4))
