#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.local/bin:$PATH"
venv=/vercel/sandbox/proofloop-races-venv

if ! command -v uv >/dev/null; then
  curl --fail --silent --show-error --location https://astral.sh/uv/install.sh | sh
fi
if ! test -x "$venv/bin/python"; then
  uv venv --python 3.12 "$venv"
fi
dependencies=$(sha256sum requirements.txt)
if [[ ! -f "$venv/proofloop-requirements" || "$(cat "$venv/proofloop-requirements")" != "$dependencies" ]]; then
  uv pip install --python "$venv/bin/python" -r requirements.txt
  printf '%s\n' "$dependencies" > "$venv/proofloop-requirements"
fi

exec "$venv/bin/python" -m uvicorn api.race_service:app --host 0.0.0.0 --port 8765
