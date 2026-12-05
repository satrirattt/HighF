FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    FB_NO_BROWSER=1 \
    FB_DATA_DIR=/tmp/highf-data

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 app \
    && mkdir -p /tmp/highf-data \
    && chown app:app /tmp/highf-data

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

USER app

CMD ["sh", "-c", "exec gunicorn --workers 1 --threads 4 --timeout 120 --bind 0.0.0.0:${PORT:-10000} app:app"]
