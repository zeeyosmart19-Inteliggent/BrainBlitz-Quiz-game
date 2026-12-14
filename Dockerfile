# BrainBlitz on Railway: one service serves the pages and the API (same address, so no CORS setup).
FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 SERVE_FRONTEND=1
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
# The pages, scripts and styles sit next to the backend folder (see .dockerignore for what stays out)
COPY . .
WORKDIR /app/backend
# ONE worker: live games are held in memory. Railway provides $PORT.
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --ws-max-size 4096 --proxy-headers --forwarded-allow-ips='*'"]
