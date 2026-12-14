#!/usr/bin/env bash
# Double-click this file to play BrainBlitz on your computer.
cd "$(dirname "$0")"
[ -d backend/.venv ] || { python3 -m venv backend/.venv && backend/.venv/bin/pip install -q -r backend/requirements.txt; }
cd backend
(sleep 3; open "http://localhost:8000/") &
echo "BrainBlitz is running at http://localhost:8000/  (close this window to stop it)"
SERVE_FRONTEND=1 DATABASE_URL="sqlite:///./local.db" JWT_SECRET="local-only-not-a-real-secret-$(hostname)-0123456789" \
ALLOWED_ORIGINS="http://localhost:8000" .venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 --reload --reload-dir .
