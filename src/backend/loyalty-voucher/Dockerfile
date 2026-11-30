# syntax=docker/dockerfile:1.7
FROM python:3.11-slim AS builder

ENV PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt /tmp/requirements.txt
RUN --mount=type=cache,target=/root/.cache/pip \
    tr -d '\r' < /tmp/requirements.txt \
    | sed 's/^fastapi\[all\]==0\.110\.0$/fastapi==0.110.0/' \
    | grep -Ev '^(pytest|pytest-asyncio|pytest-mock|black|ruff)([=<>~!\[[:space:]]|$)' > /tmp/requirements.runtime.txt \
    && pip install -r /tmp/requirements.runtime.txt

FROM builder AS runtime-venv
RUN /opt/venv/bin/python -m pip uninstall -y pip setuptools wheel \
    && rm -rf /opt/venv/bin/pip* /opt/venv/bin/wheel* \
    && find /opt/venv -name '__pycache__' -type d -prune -exec rm -rf {} + \
    && find /opt/venv -name '*.pyc' -delete

FROM builder AS test-builder
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install -r /tmp/requirements.txt

FROM python:3.11-slim AS runtime

RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home-dir /app --no-create-home app

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    SERVICE_PORT=8084 \
    UVICORN_WORKERS=1

WORKDIR /app
COPY --from=runtime-venv /opt/venv /opt/venv
COPY --chown=10001:10001 app ./app
COPY --chown=10001:10001 scripts ./scripts

EXPOSE 8084
USER 10001:10001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8084/health', timeout=3)" || exit 1

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port 8084 --workers ${UVICORN_WORKERS:-1}"]

FROM runtime AS test
USER root
COPY --from=test-builder /opt/venv /opt/venv
USER 10001:10001
COPY --chown=10001:10001 pytest.ini ./pytest.ini
COPY --chown=10001:10001 tests ./tests
CMD ["python", "-m", "pytest", "-p", "no:cacheprovider", "tests"]

FROM runtime AS production
