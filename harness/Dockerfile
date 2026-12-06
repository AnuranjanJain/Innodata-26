FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends git less && rm -rf /var/lib/apt/lists/*
COPY requirements.txt /tmp/task-foundry-requirements.txt
RUN pip install --no-cache-dir -r /tmp/task-foundry-requirements.txt
WORKDIR /app
