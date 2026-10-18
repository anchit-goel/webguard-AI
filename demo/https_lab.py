"""Run a loopback HTTPS service: python -m demo.https_lab"""

import argparse
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from demo.tls_certificates import LAB_CERT_DIR, certificate_paths, generate_certificates


class HTTPSHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = b"WebGuard local HTTPS test service\n"
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        pass


def make_https_server(directory=LAB_CERT_DIR, port=3443):
    _, certificate, key = certificate_paths(directory)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(str(certificate), str(key))
    server = ThreadingHTTPServer(("127.0.0.1", port), HTTPSHandler)
    try:
        server.socket = context.wrap_socket(
            server.socket, server_side=True, do_handshake_on_connect=False,
        )
    except Exception:
        server.server_close()
        raise
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run the local HTTPS test service.")
    parser.add_argument("--renew", action="store_true", help="Regenerate expired or missing lab certificates.")
    args = parser.parse_args()
    if args.renew or not all(path.exists() for path in certificate_paths(LAB_CERT_DIR)):
        generate_certificates(LAB_CERT_DIR)
    with make_https_server() as server:
        print("Local HTTPS lab: https://127.0.0.1:3443/", flush=True)
        print("Check it with: python -m demo.check_tls. Ctrl+C stops the lab.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
