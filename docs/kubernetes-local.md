# Run TicketBox on Kubernetes with kind

kind runs a Kubernetes cluster inside Docker on your machine. It needs Docker, `kind`, `kubectl`, about 7 GB of free memory and a `.env.dev` file (copy `.env.dev.example`).

## Quick start

```sh
docker compose --env-file .env.dev stop     # kind and Compose both use port 18091
scripts/k8s/up.sh                           # first run takes about 10-15 minutes
node scripts/smoke.mjs                      # check (see the password note below)
scripts/k8s/down.sh                         # delete the cluster and all its data
```

The web app is at http://localhost:18091. Demo accounts: `admin@ticketbox.com`, `organizer@ticketbox.com`, `staff@ticketbox.com`, `audience@ticketbox.com`, with password `password123` (or `DEMO_ACCOUNTS_PASSWORD` if you set it; then run `TICKETBOX_DEMO_PASSWORD=<password> node scripts/smoke.mjs`).

Options of `up.sh`: `--skip-build` (use the images you already have), `--no-seed` (skip the demo data), `--env-file FILE`. Running `up.sh` again keeps the data but sets every service back to one replica.

## Step by step

Follow these in order to see what `up.sh` does. Set a shortcut first:

```sh
alias k='kubectl --context kind-ticketbox -n ticketbox'
```

1. **Create the cluster.** The configuration file maps port 18091 of your machine to port 30080 in the cluster.
   ```sh
   kind create cluster --config deploy/k8s/kind-cluster.yaml
   ```
   This also switches the default `kubectl` context to `kind-ticketbox`.
2. **Build the images and load them into the cluster.** The cluster cannot see images on your machine until they are loaded.
   ```sh
   docker compose --env-file .env.dev build identity catalog ticketing checkin payment notification gateway
   for i in identity catalog ticketing checkin payment notification web; do
     kind load docker-image --name ticketbox ticketbox-$i:local
   done
   ```
3. **Create the namespace, the Secret and the ConfigMaps.** The Secret comes from the env file, so it is never in Git.
   ```sh
   kubectl --context kind-ticketbox apply -f deploy/k8s/overlays/local/namespace.yaml
   k create secret generic ticketbox-env --from-env-file=<(grep -E '^[A-Z0-9_]+=.' .env.dev)   # leaves out empty lines
   for s in identity catalog ticketing checkin; do
     k create configmap $s-db-init --from-file=10-runtime.sql=infra/postgres/$s-init.sql
   done
   k create configmap smtp-app --from-file=server.cjs=infra/smtp/server.cjs
   ```
4. **Deploy.** Look at the final YAML before you apply it.
   ```sh
   kubectl kustomize deploy/k8s/overlays/local | less
   kubectl --context kind-ticketbox apply -k deploy/k8s/overlays/local
   k get pods --watch          # Ctrl+C when every pod is Running and READY 1/1
   ```
5. **Load the demo data** (about 4 minutes).
   ```sh
   k create configmap seed-script --from-file=demo.mjs=scripts/seed/demo.mjs
   k apply -f deploy/k8s/seed-job.yaml
   k logs -f job/seed
   ```

## Manifest layout

| Directory | Contents |
| --- | --- |
| `deploy/k8s/base` | The six services and the gateway: Deployments and Services. The same on kind and on AWS. |
| `deploy/k8s/overlays/local` | PostgreSQL, Redis, RabbitMQ, an S3 test server, a mail sink and localhost addresses. |

## Try what Kubernetes gives you

```sh
k scale deployment/ticketing --replicas=2    # more replicas
k get pods -l app=ticketing
k delete pod <pod-name>                      # a new pod is created on its own
k rollout restart deployment/ticketing       # rolling update
k rollout status deployment/ticketing
```

Running all six services and the gateway with two replicas uses about 6.5 GB of memory.

## When something fails

| Question | Command |
| --- | --- |
| Which pod is broken? | `k get pods` |
| Why does a pod not run? | `k describe pod <name>`, then read Events at the bottom |
| What does the app say? | `k logs deployment/ticketing`; for the previous run: `k logs <pod> --previous` |
| Open a database shell | `k exec -it ticketing-db-0 -- psql -U ticketing_owner -d ticketbox_ticketing` |

- `ImagePullBackOff` on a `ticketbox-*` image: the image was not loaded with `kind load`.
- `Pending`: not enough memory; lower the replica count.
- Changing a database or RabbitMQ password in the env file after the cluster exists leaves the services unable to connect. Run `down.sh`, then `up.sh`.

## Payments

- **MOCK** works fully on kind.
- **VNPAY sandbox**: you can open the payment page and pay with the test card, but the order is **not** marked paid on its own. VNPAY cannot call an IPN on localhost, and the sandbox query API answers code 99 `Unexpected error` (checked on 2026-12-09). For the order to be confirmed, the IPN URL must be a public HTTPS address that reaches the system.
