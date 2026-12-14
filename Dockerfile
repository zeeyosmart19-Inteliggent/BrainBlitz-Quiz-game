# BrainBlitz on Railway: one service serves the pages and the API (same address, so no CORS setup).
FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 SERVE_FRONTEND=1
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
# The pages, scripts and styles sit next to the backend folder (see .dockerignore for what stays out)
COPY . .
WORKDIR /app/backend
# ENTRYPOINT (not CMD) so a "Start Command" typed in Railway's settings can't break the port handling
ENTRYPOINT ["python", "start.py"]
