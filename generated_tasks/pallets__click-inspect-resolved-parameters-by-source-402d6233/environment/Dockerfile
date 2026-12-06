FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends git less && rm -rf /var/lib/apt/lists/*
COPY requirements.txt /tmp/task-foundry-requirements.txt
RUN pip install --no-cache-dir -r /tmp/task-foundry-requirements.txt
WORKDIR /app

RUN git init && git remote add origin https://github.com/pallets/click.git \
    && git fetch --depth 1 origin cf19179e8e2fd54c601378cec9e0d21bb12b6fb1 && git checkout --detach FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "cf19179e8e2fd54c601378cec9e0d21bb12b6fb1"
RUN pip install --no-cache-dir -e .
ENV PYTHONPATH=/app/src
