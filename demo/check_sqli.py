"""Compare the existing SQL detector against the running local SQLite examples."""

import json

from tools.sqli_detector import test_sql_injection


if __name__ == "__main__":
    results = []
    for path in ("/sql/unsafe", "/sql/safe"):
        report = test_sql_injection("http://127.0.0.1:3001" + path, "q")
        if report["status"] == "success" and report.get("baseline", {}).get("status_code") != 200:
            report["status"] = "error"
            report["error"] = "Demo baseline did not return HTTP 200. Restart the updated demo.xss_lab server."
        results.append(report)
    print(json.dumps(results, indent=4))
