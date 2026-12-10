#!/usr/bin/env bash
# Builds the seven images and pushes them to Amazon ECR. Run it yourself after creating the repositories.
# Usage: scripts/aws/push-images.sh --registry ACCOUNT_ID.dkr.ecr.ap-southeast-2.amazonaws.com [--tag TAG] [--env-file FILE]
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"

registry=""
tag="demo"
env_file="$root/.env.prod"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --registry) [[ $# -ge 2 ]] || { echo "--registry needs a value" >&2; exit 2; }; registry="$2"; shift 2 ;;
    --tag) [[ $# -ge 2 ]] || { echo "--tag needs a value" >&2; exit 2; }; tag="$2"; shift 2 ;;
    --env-file) [[ $# -ge 2 ]] || { echo "--env-file needs a file" >&2; exit 2; }; env_file="$(realpath -m "$2")"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done
[[ -n "$registry" ]] || { echo "--registry is required" >&2; exit 2; }
[[ -r "$env_file" ]] || { echo "Cannot read environment file: $env_file" >&2; exit 1; }
cd "$root"

aws ecr get-login-password --region ap-southeast-2 | docker login --username AWS --password-stdin "$registry"
docker compose --env-file "$env_file" build identity catalog ticketing checkin payment notification gateway
for image in identity catalog ticketing checkin payment notification web; do
  docker tag "ticketbox-$image:local" "$registry/ticketbox-$image:$tag"
  docker push "$registry/ticketbox-$image:$tag"
done
echo "Pushed seven images with tag $tag"
