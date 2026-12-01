#!/usr/bin/env bash
# Usage: scripts/k8s-deploy.sh <staging|production> <image>
# Deploys the image to the kind cluster with kubectl and waits for the rollout.
set -euo pipefail
ENV_NAME="$1"; IMAGE="$2"

kubectl get namespace "$ENV_NAME" >/dev/null 2>&1 || kubectl create namespace "$ENV_NAME"

sed -e "s|IMAGE_PLACEHOLDER|$IMAGE|" -e "s|ENV_PLACEHOLDER|$ENV_NAME|" k8s/deployment.yaml \
  | kubectl apply -n "$ENV_NAME" -f -
kubectl apply -n "$ENV_NAME" -f "k8s/service-$ENV_NAME.yaml"

if ! kubectl rollout status deployment/relay -n "$ENV_NAME" --timeout=120s; then
  kubectl get pods -n "$ENV_NAME"
  kubectl describe deployment/relay -n "$ENV_NAME" | tail -20
  exit 1
fi
kubectl get pods,svc -n "$ENV_NAME"
echo "Deployed $IMAGE to $ENV_NAME"
