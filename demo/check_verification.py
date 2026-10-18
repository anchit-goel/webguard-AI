"""Verify one SQL and one HTML finding against the running local demo."""

import json

from tools.finding_verifier import verify_finding
from tools.sqli_detector import test_sql_injection
from tools.xss_detector import test_reflected_xss


if __name__ == "__main__":
    target = "http://127.0.0.1:3001"
    sql_finding = test_sql_injection(target + "/sql/unsafe", "q")["findings"][0]
    html_finding = test_reflected_xss(target + "/unsafe", "q")["findings"][0]
    print(json.dumps({
        "sql_verification": verify_finding(target, sql_finding),
        "html_verification": verify_finding(target, html_finding, browser_verify=True),
    }, indent=4))
