# Tasks

## 1. Cluster and dependencies

- [x] 1.1 kind cluster configuration and `local` overlay skeleton with the namespace
- [x] 1.2 PostgreSQL (six), Redis, RabbitMQ, object store with bucket, mail sink; all ready

## 2. Applications

- [x] 2.1 Identity first: Deployment, Service, settings, probes; ready against its database
- [x] 2.2 The other five services
- [x] 2.3 Gateway with NodePort; seed Job

## 3. Scripts, guide and CI

- [x] 3.1 `scripts/k8s/up.sh` and `down.sh`
- [x] 3.2 Step-by-step guide in `docs/`
- [x] 3.3 CI renders both the base and the `local` overlay

## 4. Verification

- [x] 4.1 Fresh deploy and repeated deploy; smoke check (with the demo password the environment uses)
- [x] 4.2 Scale each service to two replicas; delete a pod and run a rolling restart under requests
- [x] 4.3 Restart a database pod and confirm the data remains; record memory use
- [x] 4.4 Upload an artist document and a guest list; confirm they are stored in the object store
- [x] 4.5 One VNPAY sandbox payment end to end; record whether the order is confirmed
