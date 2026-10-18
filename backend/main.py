
from pathlib import Path
import sys

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from tools.http_analyzer import analyze_http
from tools.nmap_scanner import scan_target

app = FastAPI(
    title="WebGuard AI API",
    description="Local security assessment tool API",
    version="0.1.0"
)


class TargetRequest(BaseModel):
    target: str = "127.0.0.1"
    authorized: bool = False


def check_authorization(request):
    if not request.authorized:
        raise HTTPException(
            status_code=403,
            detail="Confirm authorization before running an assessment."
        )

    if request.target not in ("127.0.0.1", "localhost", "::1"):
        raise HTTPException(
            status_code=400,
            detail="This development API only permits loopback targets."
        )


@app.get("/")
def home():
    return {
        "message": "WebGuard AI API is running",
        "status": "ok"
    }


@app.post("/api/http-analysis")
def run_http_analysis(request: TargetRequest):
    check_authorization(request)

    try:
        result = analyze_http(
            "http://127.0.0.1:3000"
            if request.target in ("127.0.0.1", "localhost", "::1")
            else request.target
        )
        return result
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@app.post("/api/nmap-scan")
def run_nmap_scan(request: TargetRequest):
    check_authorization(request)

    target = "127.0.0.1" if request.target == "localhost" else request.target

    result = scan_target(target)
    if result["status"] == "failed":
        raise HTTPException(
            status_code=500,
            detail=result["error"] or "Nmap scan failed"
        )

    return result
