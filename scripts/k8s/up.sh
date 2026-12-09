#!/usr/bin/env bash
# Deploys TicketBox to a local kind cluster. Safe to run again.
# Usage: scripts/k8s/up.sh [--env-file FILE] [--skip-build] [--no-seed]
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"

env_file="$root/.env.dev"
build=1
seed=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file)
      [[ $# -ge 2 ]] || { echo "--env-file needs a file" >&2; exit 2; }
      env_file="$(realpath -m "$2")"; shift 2 ;;
    --skip-build) build=0; shift ;;
    --no-seed) seed=0; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done
cd "$root"
[[ -r "$env_file" ]] || { echo "Cannot read environment file: $env_file (copy .env.dev.example)" >&2; exit 1; }

cluster=ticketbox
k() { kubectl --context "kind-$cluster" "$@"; }
kn() { k -n ticketbox "$@"; }
apply_configmap() { kn create configmap "$@" --dry-run=client -o yaml | kn apply -f -; }

if ! kind get clusters 2>/dev/null | grep -qx "$cluster"; then
  kind create cluster --config deploy/k8s/kind-cluster.yaml
fi

images=(identity catalog ticketing checkin payment notification web)
if [[ $build -eq 1 ]]; then
  docker compose --env-file "$env_file" build identity catalog ticketing checkin payment notification gateway
fi
for image in "${images[@]}"; do
  kind load docker-image --name "$cluster" "ticketbox-$image:local"
done

k apply -f deploy/k8s/overlays/local/namespace.yaml
# Empty values are left out so that application defaults apply, as with Compose.
secrets=$(mktemp)
trap 'rm -f "$secrets"' EXIT
grep -E '^[A-Za-z_][A-Za-z0-9_]*=.' "$env_file" > "$secrets"
kn create secret generic ticketbox-env --from-env-file="$secrets" --dry-run=client -o yaml | kn apply -f -
for service in identity catalog ticketing checkin; do
  apply_configmap "$service-db-init" --from-file="10-runtime.sql=infra/postgres/$service-init.sql"
done
apply_configmap smtp-app --from-file=server.cjs=infra/smtp/server.cjs

existing=$(kn get deployment -o name)
k apply -k deploy/k8s/overlays/local

# A rebuilt image keeps its tag, and a changed Secret does not restart pods by itself.
if [[ -n "$existing" ]]; then
  kn rollout restart deployment identity catalog ticketing checkin payment notification gateway
fi

for workload in $(kn get statefulset -o name); do
  kn rollout status "$workload" --timeout=300s
done
for workload in $(kn get deployment -o name); do
  kn rollout status "$workload" --timeout=420s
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

echo "TicketBox is ready on http://localhost:18091"
