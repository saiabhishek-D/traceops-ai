FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PATH="/opt/venv/bin:$PATH"
WORKDIR /app

FROM base AS api-deps
COPY apps/api/requirements.txt ./
RUN python -m venv /opt/venv && pip install --no-cache-dir -r requirements.txt

FROM api-deps AS worker-deps
COPY apps/api/requirements-worker.txt ./
RUN pip install --no-cache-dir -r requirements-worker.txt

FROM base AS app
COPY apps/api/traceops ./traceops
COPY apps/api/alembic.ini ./
COPY apps/api/migrations ./migrations
COPY db/001_initial.sql ./db/001_initial.sql

FROM app AS api
COPY --from=api-deps /opt/venv /opt/venv
USER 10001:10001
EXPOSE 8000
CMD ["sh", "-c", "exec python -m uvicorn traceops.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]

FROM app AS worker
COPY --from=worker-deps /opt/venv /opt/venv
USER 10001:10001
CMD ["sh", "-c", "python -m alembic upgrade head && exec python -m traceops.worker"]
