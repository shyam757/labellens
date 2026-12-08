FROM ghcr.io/astral-sh/uv:0.12.1@sha256:cf4eedcaa81655197f625739489effcbe71b61ceb1506f332c3facae5deceded AS uv

FROM python:3.12-slim-bookworm@sha256:44cf1793efa7c7a476bb0f2cff81443f4a072c90c1cb127e2924933daa3e8c64

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    UV_PYTHON_DOWNLOADS=never \
    MALLOC_ARENA_MAX=2 \
    PATH=/workspace/backend/.venv/bin:$PATH \
    HF_HOME=/home/labellens/.cache/huggingface

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 labellens \
    && useradd --uid 10001 --gid 10001 --create-home labellens \
    && install -d -o labellens -g labellens "$HF_HOME"

COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /workspace/backend
COPY README.md /workspace/README.md
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --extra postgres --no-install-project

COPY backend/app ./app
COPY data/curated /workspace/data/curated

USER labellens
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port \"${PORT:-8000}\""]
