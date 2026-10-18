import threading
import unittest
from contextlib import contextmanager
from tempfile import TemporaryDirectory
from unittest.mock import patch

from demo.https_lab import make_https_server
from demo.tls_certificates import generate_certificates
from tools.tls_analyzer import analyze_tls


@contextmanager
def tls_lab(**certificate_options):
    with TemporaryDirectory() as directory:
        ca_path, _, _ = generate_certificates(directory, **certificate_options)
        with make_https_server(directory, port=0) as server:
            # Invalid-certificate tests intentionally abort server handshakes.
            with patch.object(server, "handle_error"):
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    yield f"https://127.0.0.1:{server.server_port}", str(ca_path)
                finally:
                    server.shutdown()
                    thread.join()


class TLSAnalyzerTests(unittest.TestCase):
    def test_trusted_local_certificate_connects_and_reports_details(self):
        with tls_lab() as (target, ca_file):
            result = analyze_tls(target, ca_file=ca_file)
        self.assertEqual(result["status"], "success", result)
        self.assertTrue(result["certificate_verified"])
        self.assertEqual(result["trust_source"], "custom_ca_file")
        self.assertIn(result["tls_version"], ("TLSv1.2", "TLSv1.3"))
        self.assertTrue(result["cipher"])
        self.assertTrue(result["certificate"]["subject"])
        self.assertTrue(result["certificate"]["issuer"])
        self.assertTrue(result["certificate"]["expires_at"])
        self.assertGreater(result["certificate"]["days_remaining"], 0)
        self.assertFalse(result["certificate"]["expired"])

    def test_untrusted_lab_certificate_is_rejected(self):
        with tls_lab() as (target, _):
            result = analyze_tls(target)
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["error_type"], "certificate_verification_failed")
        self.assertFalse(result["certificate_verified"])

    def test_expired_certificate_is_rejected_even_with_trusted_ca(self):
        with tls_lab(expired=True) as (target, ca_file):
            result = analyze_tls(target, ca_file=ca_file)
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["error_type"], "certificate_verification_failed")
        self.assertIn("expired", result["error"].lower())

    def test_address_mismatch_is_rejected_even_with_trusted_ca(self):
        with tls_lab(include_loopback_ips=False) as (target, ca_file):
            result = analyze_tls(target, ca_file=ca_file)
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["error_type"], "certificate_verification_failed")
        self.assertIn("mismatch", result["error"].lower())

    def test_invalid_target_is_rejected_before_connecting(self):
        with patch("tools.tls_analyzer.socket.create_connection") as connect:
            for target in ("http://127.0.0.1", "https://127.0.0.1:bad", "https://127.0.0.1:99999"):
                with self.subTest(target=target):
                    self.assertEqual(analyze_tls(target)["status"], "error")
            self.assertEqual(analyze_tls("https://example.invalid")["status"], "blocked")
            connect.assert_not_called()


if __name__ == "__main__":
    unittest.main()
