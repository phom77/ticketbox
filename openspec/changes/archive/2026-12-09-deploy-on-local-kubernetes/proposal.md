# Run TicketBox on a local Kubernetes cluster

## Why

The applications are ready for an orchestrator, but the repository can only run them with Docker Compose. Before the short-lived AWS demonstration the product owner wants to run the system on Kubernetes locally, understand it, and rehearse scaling and recovery without cloud cost.

## What Changes

- Add Kustomize manifests: a base with the six services and the gateway, and a `local` overlay with PostgreSQL, Redis, RabbitMQ, an S3-compatible server, the mail sink and demo seeding.
- Add scripts that create a kind cluster, build and load the images, create secrets from an environment file, deploy, and tear everything down.
- Serve the web app on `http://localhost:18091`, as with Compose.
- Add a step-by-step guide so each action can also be run by hand.
- Check in CI that the manifests render.

## Capabilities

### New Capabilities

- `local-kubernetes-deployment`: run, scale and recover the whole system on a local cluster.

## Impact

- New files under `deploy/k8s/` and `scripts/k8s/`; a guide in `docs/`.
- No application behaviour, HTTP or message contract changes. Docker Compose keeps working.
- Out of scope: AWS manifests and resources, autoscaling, monitoring stack, ingress controller and TLS, running a cluster in CI.
