"""Print cookie-only results from the running local demo on port 3001."""

import json

from tools.http_analyzer import analyze_http


if __name__ == "__main__":
    results = []
    for path in ("/cookies/weak", "/cookies/secure"):
        target = "http://127.0.0.1:3001" + path
        report = analyze_http(target)
        status = report["status"]
        error = report["error"]
        if status == "success" and report["status_code"] != 200:
            status = "error"
            error = "Demo route unavailable. Restart the updated demo.xss_lab server."
        results.append({
            "target": target,
            "status": status,
            "status_code": report["status_code"],
            "cookies": report["cookies"],
            "cookie_findings": [f for f in report["findings"] if f["type"] == "COOKIE_SECURITY"],
            "error": error,
        })
    print(json.dumps(results, indent=4))
