#!/bin/sh
set -eu
python -m alembic upgrade head
python -m demo.xss_lab &
exec python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --workers 1
