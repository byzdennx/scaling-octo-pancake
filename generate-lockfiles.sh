#!/usr/bin/env sh
set -eu
for service in central-server school-server; do
  (cd "$service" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund)
done
echo "Lockfiles generated. Commit both package-lock.json files; then change Dockerfile install command to npm ci --omit=dev."
