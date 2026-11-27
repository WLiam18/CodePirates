#!/usr/bin/env bash
set -euo pipefail

export HF_HOME=/vercel/sandbox/model-cache
export SQLITE_PATH=/vercel/sandbox/proofloop-data/assessment.sqlite3
export OMP_NUM_THREADS=1
venv=/vercel/sandbox/proofloop-venv

if ! command -v docker >/dev/null; then
  sudo -n apt-get update -qq
  sudo -n apt-get install -y -qq docker.io
fi
if ! docker info >/dev/null 2>&1; then
  if ! sudo -n docker info >/dev/null 2>&1; then
    sudo -n dockerd --group "$(id -gn)" > /tmp/proofloop-docker.log 2>&1 &
  fi
  for attempt in $(seq 1 40); do
    if sudo -n docker info >/dev/null 2>&1; then
      sudo -n chgrp "$(id -gn)" /var/run/docker.sock
      if docker info >/dev/null 2>&1; then break; fi
    fi
    sleep 1
  done
fi
docker info >/dev/null
for image in python:3.12-alpine node:22-alpine; do
  docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image"
done

export PATH="$HOME/.local/bin:$PATH"
if ! test -x "$venv/bin/python"; then
  if ! command -v uv >/dev/null; then
    curl --fail --silent --show-error --location https://astral.sh/uv/install.sh | sh
  fi
  uv venv --python 3.12 "$venv"
fi
dependencies=$(sha256sum requirements.txt requirements-laya.txt)
if [[ ! -f "$venv/proofloop-requirements" || "$(cat "$venv/proofloop-requirements")" != "$dependencies" ]]; then
  uv pip install --python "$venv/bin/python" --index-url https://download.pytorch.org/whl/cpu torch==2.8.0+cpu
  uv pip install --python "$venv/bin/python" -r requirements.txt -r requirements-laya.txt
  "$venv/bin/python" -m api.preload
  printf '%s\n' "$dependencies" > "$venv/proofloop-requirements"
fi
export HF_HUB_OFFLINE=1

if [[ ! -f "${SQLITE_PATH}.seeded" ]]; then
  "$venv/bin/python" -m api.seed
  touch "${SQLITE_PATH}.seeded"
fi
exec "$venv/bin/python" -m uvicorn api.main:app --host 0.0.0.0 --port 8765
