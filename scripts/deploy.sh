#!/usr/bin/env bash
# Usage: scripts/deploy.sh <image> <container-name> <host-port> <environment>
# Replaces the running container with the new image, then verifies health.
set -euo pipefail
IMAGE="$1"; NAME="$2"; PORT="$3"; ENV_NAME="$4"

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" --restart unless-stopped \
  -p "$PORT:3000" -e DEPLOY_ENV="$ENV_NAME" "$IMAGE"

echo "Waiting for $NAME to become healthy..."
for i in $(seq 1 20); do
  if docker exec "$NAME" wget -qO- http://localhost:3000/api/health >/dev/null 2>&1; then
    echo "Deployed $IMAGE to $ENV_NAME on port $PORT"; exit 0
  fi
  sleep 2
done
echo "Health check failed"; docker logs "$NAME" || true; exit 1
