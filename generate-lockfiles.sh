#!/usr/bin/env sh
set -eu
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
for service in central-server school-server; do
  (cd "$ROOT/$service" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund)
done
