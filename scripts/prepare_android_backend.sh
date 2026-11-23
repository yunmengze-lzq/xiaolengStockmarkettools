#!/usr/bin/env bash
set -euo pipefail
project_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$project_root"
destination=apps/dsa-android/build/python
mkdir -p "$destination"
rsync -a --exclude '__pycache__' --exclude '.env*' api src bot data_provider strategies templates "$destination/"
cp main.py server.py "$destination/"
cp .env.example "$destination/env.example"
