FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Don't run the API as root.
RUN useradd --create-home --uid 1000 kalfa
USER kalfa

EXPOSE 8000

# Apply migrations, then start the API. exec makes uvicorn PID 1 so it gets
# SIGTERM and shuts down gracefully.
CMD ["sh", "-c", "python -m app.migrate && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
