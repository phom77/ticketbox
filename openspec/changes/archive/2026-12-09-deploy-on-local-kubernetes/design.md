# Design

## Layout

```
deploy/k8s/
  kind-cluster.yaml       one node; host 127.0.0.1:18091 -> NodePort 30080
  base/                   Deployments and Services: six services and the gateway
  overlays/local/         dependencies, local settings, seed Job
scripts/k8s/              up.sh, down.sh
```

The base holds only what is the same on kind and on AWS. A later `aws` overlay points the same base at managed services.

## Decisions

- **Kustomize, not Helm.** It ships with `kubectl` and the repository has one application with two targets.
- **One namespace `ticketbox`.** Service names match the Compose names, so connection URLs stay the same.
- **Gateway stays Nginx in the web image,** exposed by NodePort. `UPSTREAM_SUFFIX` is `.ticketbox.svc.cluster.local` and `NGINX_RESOLVER` is the cluster DNS address, because Nginx's resolver ignores search domains.
- **Dependencies run as single-replica StatefulSets with volumes:** six PostgreSQL instances (one per service, as in Compose), Redis, RabbitMQ and the object store. The runtime-role scripts in `infra/postgres/` are mounted into the database initialisation directory, not copied.
- **Object storage is `adobe/s3mock`,** the server the storage tests already use, so the conditional writes the claim markers need are known to work. It is a test server and is used on kind only.
- **Secrets are never written to the repository.** `up.sh` creates a Secret from the chosen environment file (default `.env.dev`); each Deployment references only the keys it needs. Non-secret settings are in ConfigMaps. The overlay forces `TICKETBOX_STORAGE_TYPE=s3`.
- **Probes** use the existing liveness and readiness endpoints, with a startup probe so a slow JVM start is not killed. Rolling updates use `maxUnavailable: 0`.
- **Resources:** one replica each by default. Memory requests are sized for a 22 GB workstation; limits follow the Compose `mem_limit` values. Compose must be stopped first, since both use port 18091.
- **Images** keep their `ticketbox-*:local` names and are loaded with `kind load`; `imagePullPolicy: IfNotPresent`.

## Risks

- Memory: the node used 4.3 GiB with one replica of everything and 6.5 GiB with two replicas of the services and gateway (idle demo data, not under load).
- VNPAY: a sandbox card payment completed on 2026-12-09, but the order stayed unpaid on kind. The sandbox cannot reach a localhost IPN, and its query API answered code 99 "Unexpected error", also for an unknown merchant code. A signed IPN simulated against the local gateway did mark the order paid. Real confirmation therefore needs a public HTTPS IPN URL.
