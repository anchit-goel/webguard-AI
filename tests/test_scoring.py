from types import SimpleNamespace
import unittest

from backend.services.scoring import score_findings


def finding(identifier, severity, status, confidence=0.5, fingerprint=None):
    return SimpleNamespace(id=identifier, effective_severity=severity, status=status, confidence=confidence, fingerprint=fingerprint or identifier)


class ScoringTests(unittest.TestCase):
    def test_policy_example_and_order_independence(self):
        rows = [finding("high", "HIGH", "confirmed"), finding("medium", "MEDIUM", "potential")]
        first = score_findings(rows, True)
        second = score_findings(list(reversed(rows)), True)
        self.assertEqual(first["risk_points"], 9)
        self.assertEqual(first["security_score"], 73.0)
        self.assertEqual(first["overall_risk"], "HIGH")
        self.assertEqual(first["actionable_finding_ids"], second["actionable_finding_ids"])

    def test_dedup_and_status_effects(self):
        row = finding("first", "MEDIUM", "potential", fingerprint="same")
        self.assertEqual(score_findings([row, row], True)["security_score"], 94.0)
        stronger = finding("second", "MEDIUM", "confirmed", fingerprint="same")
        self.assertEqual(score_findings([row, stronger], True)["security_score"], score_findings([stronger, row], True)["security_score"])
        self.assertEqual(score_findings([row, stronger], True)["security_score"], 88.0)
        self.assertEqual(score_findings([finding("review", "MEDIUM", "needs_review")], True)["security_score"], 97.0)
        self.assertEqual(score_findings([finding("false", "HIGH", "false_positive")], True)["security_score"], 100.0)

    def test_no_security_check_is_unknown_and_incomplete_is_provisional(self):
        row = finding("x", "HIGH", "potential")
        result = score_findings([row], False, provisional=True, limitations=["HTTP unavailable"])
        self.assertIsNone(result["security_score"])
        self.assertEqual(result["overall_risk"], "UNKNOWN")
        self.assertTrue(result["provisional"])
        self.assertEqual(result["limitations"], ["HTTP unavailable"])
