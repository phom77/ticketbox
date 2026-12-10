#!/usr/bin/env bash
# Deploys TicketBox to the EKS cluster your kubectl context points at. Safe to run again.
# Usage: scripts/aws/deploy.sh --registry REGISTRY --bucket BUCKET [--tag TAG] [--public-url URL] [--env-file FILE] [--no-seed]
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"

registry=""
bucket=""
tag="demo"
public_url="http://localhost"
env_file="$root/.env.prod"
seed=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --registry) [[ $# -ge 2 ]] || { echo "--registry needs a value" >&2; exit 2; }; registry="$2"; shift 2 ;;
    --bucket) [[ $# -ge 2 ]] || { echo "--bucket needs a value" >&2; exit 2; }; bucket="$2"; shift 2 ;;
    --tag) [[ $# -ge 2 ]] || { echo "--tag needs a value" >&2; exit 2; }; tag="$2"; shift 2 ;;
    --public-url) [[ $# -ge 2 ]] || { echo "--public-url needs a value" >&2; exit 2; }; public_url="${2%/}"; shift 2 ;;
    --env-file) [[ $# -ge 2 ]] || { echo "--env-file needs a file" >&2; exit 2; }; env_file="$(realpath -m "$2")"; shift 2 ;;
    --no-seed) seed=0; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done
[[ -n "$registry" && -n "$bucket" ]] || { echo "--registry and --bucket are required" >&2; exit 2; }
[[ -r "$env_file" ]] || { echo "Cannot read environment file: $env_file" >&2; exit 1; }
cd "$root"

context=$(kubectl config current-context)
case "$context" in kind-*) echo "kubectl points at $context, not an EKS cluster" >&2; exit 1 ;; esac
echo "Deploying to context: $context"
kn() { kubectl -n ticketbox "$@"; }
apply_configmap() { kn create configmap "$@" --dry-run=client -o yaml | kn apply -f -; }

# CoreDNS address of this cluster, used by the gateway to resolve service names.
resolver=$(kubectl -n kube-system get service kube-dns -o jsonpath='{.spec.clusterIP}')

kubectl apply -f deploy/k8s/overlays/local/namespace.yaml
secrets=$(mktemp)
trap 'rm -f "$secrets"' EXIT
grep -E '^[A-Za-z_][A-Za-z0-9_]*=.' "$env_file" > "$secrets"
kn create secret generic ticketbox-env --from-env-file="$secrets" --dry-run=client -o yaml | kn apply -f -
for service in identity catalog ticketing checkin; do
  apply_configmap "$service-db-init" --from-file="10-runtime.sql=infra/postgres/$service-init.sql"
done
apply_configmap smtp-app --from-file=server.cjs=infra/smtp/server.cjs

existing=$(kn get deployment -o name 2>/dev/null || true)
kubectl kustomize deploy/k8s/overlays/aws \
  | sed -e "s|__REGISTRY__|$registry|g" -e "s|__TAG__|$tag|g" -e "s|__BUCKET__|$bucket|g" \
        -e "s|__PUBLIC_URL__|$public_url|g" -e "s|172.20.0.10|$resolver|g" \
  | kubectl apply -f -

# The placeholders are replaced after Kustomize names the ConfigMap, so a changed value keeps the same
# ConfigMap name and pods do not restart on their own. Restart them when this is not the first run.
if [[ -n "$existing" ]]; then
  kn rollout restart deployment identity catalog ticketing checkin payment notification gateway
fi

for workload in $(kn get statefulset -o name); do
  kn rollout status "$workload" --timeout=420s
done
for workload in $(kn get deployment -o name); do
  kn rollout status "$workload" --timeout=480s
done

if [[ $seed -eq 1 ]]; then
  apply_configmap seed-script --from-file=demo.mjs=scripts/seed/demo.mjs
  kn delete job seed --ignore-not-found
  kn apply -f deploy/k8s/seed-job.yaml
  echo "Seeding demo data (a few minutes)..."
  if ! kn wait --for=condition=complete job/seed --timeout=900s; then
    kn logs job/seed --tail=30 >&2
    exit 1
  fi
fi

address=$(kn get ingress gateway -o jsonpath='{.status.loadBalancer.ingress[0].hostname}' 2>/dev/null || true)
echo "Load balancer address: ${address:-not ready yet (run: kubectl -n ticketbox get ingress)}"
if [[ "$public_url" == "http://localhost" ]]; then
  echo "Next: run this script again with --public-url http://<address> --no-seed"
fi
