#!/usr/bin/env bash
set -euo pipefail
project_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$project_root"
destination=apps/dsa-android/build/python
mkdir -p "$destination/static"
rsync -a --exclude '__pycache__' --exclude '.env*' api src bot data_provider strategies templates "$destination/"
cp main.py server.py "$destination/"
cp static/stocks.index.json "$destination/static/"
cp .env.example "$destination/env.example"
"${ANDROID_BUILD_PYTHON:-python3.13}" -m pip wheel --no-deps --require-hashes \
    --wheel-dir apps/dsa-android/build/wheels -r apps/dsa-android/requirements-source-wheels.txt
