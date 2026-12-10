# Demo deployment on Amazon EKS (Sydney, ap-southeast-2)

A short-lived demo: build it, record it, delete it. You create every AWS resource yourself in the console; this guide and the files in `deploy/k8s/overlays/aws` and `scripts/aws` only describe what to create and deploy to it. Nothing here calls AWS for you except `push-images.sh`, which you run (it logs in to ECR and pushes images).

## What gets built

```
Internet -> ALB (public subnets, 2 AZs) -> gateway pods (nginx + web) -> six services
                                                         |
 private subnets, 2 AZs: 2 EC2 nodes (t3.large) running the pods, including PostgreSQL x6, Redis and RabbitMQ on EBS gp3
 S3 bucket for uploads (Pod Identity)     ECR for the seven images      1 NAT gateway for outbound traffic
```

Differences from the kind setup:

| Topic | kind | EKS demo |
|---|---|---|
| Images | loaded into the node | pulled from ECR |
| Databases, Redis, RabbitMQ | pods | the same pods, on EBS gp3 volumes |
| Object storage | s3mock pod | a real S3 bucket, credentials from Pod Identity |
| Entry point | NodePort to port 18091 | Ingress, served by an ALB |
| DNS for the gateway | 10.96.0.10 | the cluster's kube-dns address (found by `deploy.sh`) |
| Payments | MOCK provider | MOCK provider (no VNPAY: it needs a public HTTPS callback and a domain) |

EBS volumes live in one AZ. A database pod can only run on a node in the AZ of its volume, so if that node dies the pod waits for another node in that AZ. This is acceptable for a demo and means there is no replication of data.

## Cost and safety first

- Roughly 0.35 USD per hour while everything runs: EKS control plane 0.10, two t3.large nodes about 0.17, NAT gateway 0.045 plus data, ALB about 0.025, EBS and S3 cents.
- In AWS Settings and the Billing console, **create a budget alert before creating anything**, and note whether your project has a spend limit.
- Do the work in one sitting and delete everything at the end (last section).
- Confirm the Region in AWS Settings > View all projects > Overview. Everything below uses ap-southeast-2. If a console page offers another Region, do not use it.

## 0. Prepare locally

1. Tools: Docker, `kubectl`, `helm` and the AWS CLI configured for your project.
2. `.env.prod` (git-ignored): copy `.env.dev.example` and replace every `*-local-only` password, `JWT_SECRET` and `SPLIT_SERVICE_TOKEN` with new random values (the JWT secret needs at least 64 characters). Leave the VNPAY values empty.
3. Pick a bucket name that is unique worldwide, for example `ticketbox-demo-<account id>`.

## 1. Network (VPC)

Console > VPC > Create VPC > **VPC and more**:

- Name `ticketbox`, IPv4 CIDR `10.0.0.0/16`.
- Two Availability Zones, two public subnets, two private subnets.
- NAT gateways: **In 1 AZ** (cheaper; outbound traffic of the other AZ crosses AZs and stops if that AZ fails).
- VPC endpoints: **S3 Gateway** (free; keeps S3 and image-layer traffic off the NAT).
- DNS hostnames and DNS resolution: enabled.

Then add subnet tags (VPC > Subnets > Manage tags). The wizard does not add them and the ALB will not be created without them:

- both public subnets: `kubernetes.io/role/elb` = `1`
- both private subnets: `kubernetes.io/role/internal-elb` = `1`

## 2. Image registry (ECR)

Create seven **private** repositories, named exactly: `ticketbox-identity`, `ticketbox-catalog`, `ticketbox-ticketing`, `ticketbox-checkin`, `ticketbox-payment`, `ticketbox-notification`, `ticketbox-web`.

Push the images from your machine (takes a while on the first build):

```sh
scripts/aws/push-images.sh --registry <account id>.dkr.ecr.ap-southeast-2.amazonaws.com
```

## 3. Bucket (S3)

Create a general purpose bucket in ap-southeast-2 with the name you chose, **Block all public access** on (the default). Uploaded images are served through the app, so the bucket stays private.

## 4. IAM roles

Create these in IAM > Roles. The "managed IAM experience" of your project may restrict some actions; if a step is denied, stop and check the SCP documentation linked in AWS Settings before retrying.

1. **Cluster role** `ticketbox-eks-cluster`: trusted entity EKS - Cluster, policy `AmazonEKSClusterPolicy`.
2. **Node role** `ticketbox-eks-node`: trusted entity EC2, policies `AmazonEKSWorkerNodePolicy`, `AmazonEKS_CNI_Policy`, `AmazonEC2ContainerRegistryReadOnly`.
3. **EBS CSI role** `ticketbox-ebs-csi`: trusted entity EKS - Pod Identity (trust principal `pods.eks.amazonaws.com`), policy `AmazonEBSCSIDriverPolicy`.
4. **Load balancer controller role** `ticketbox-alb-controller`: same Pod Identity trust. First create a policy from `iam_policy.json` of the controller release you install (https://github.com/kubernetes-sigs/aws-load-balancer-controller, `docs/install/iam_policy.json` for that tag), then attach it.
5. **S3 access role** `ticketbox-s3-access`: same Pod Identity trust, with an inline policy limited to the bucket:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::<bucket>" },
       { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], "Resource": "arn:aws:s3:::<bucket>/*" }
     ]
   }
   ```

## 5. Cluster (EKS)

Console > EKS > Create cluster > **Custom configuration**:

- Turn **EKS Auto Mode off.** This guide uses a managed node group so that you control the two nodes, and installs the controller yourself. (Auto Mode would manage nodes, EBS and the ALB for you, but the manifests here assume the standard setup.)
- Name `ticketbox`, cluster role `ticketbox-eks-cluster`, the current default Kubernetes version.
- Networking: VPC `ticketbox`, the **two private subnets**, the default cluster security group, API endpoint access **Public and private** so `kubectl` works from your machine.
- Add-ons: keep CoreDNS, kube-proxy, Amazon VPC CNI, and add **Amazon EKS Pod Identity Agent** and **Amazon EBS CSI Driver**. For the EBS CSI driver, choose the Pod Identity role `ticketbox-ebs-csi`.
- Access: the creator gets cluster admin through an access entry by default.

When the cluster is **Active** (about 10 minutes), add compute: cluster > Compute > Add node group.

- Name `workers`, node role `ticketbox-eks-node`, AMI Amazon Linux 2023, **t3.large**, disk 30 GiB.
- Scaling: minimum 2, desired 2, maximum 2.
- Subnets: the two private subnets (one node lands in each AZ).

Connect `kubectl`:

```sh
aws eks update-kubeconfig --region ap-southeast-2 --name ticketbox
kubectl get nodes        # two nodes, Ready, one per AZ
```

## 6. Pod Identity associations

Cluster > Access > Pod Identity associations > Create:

| Namespace | Service account | Role |
|---|---|---|
| `kube-system` | `aws-load-balancer-controller` | `ticketbox-alb-controller` |
| `ticketbox` | `storage-access` | `ticketbox-s3-access` |

The second service account is created by the manifests in step 8 (Catalog and Check-in run under it). The association can exist before the account does.

## 7. Install the load balancer controller

```sh
helm repo add eks https://aws.github.io/eks-charts && helm repo update eks
helm install aws-load-balancer-controller eks/aws-load-balancer-controller -n kube-system \
  --set clusterName=ticketbox \
  --set region=ap-southeast-2 \
  --set vpcId=<vpc id> \
  --set serviceAccount.create=true \
  --set serviceAccount.name=aws-load-balancer-controller
kubectl -n kube-system rollout status deployment aws-load-balancer-controller
```

## 8. Deploy TicketBox

```sh
scripts/aws/deploy.sh \
  --registry <account id>.dkr.ecr.ap-southeast-2.amazonaws.com \
  --bucket <bucket>
```

The script refuses to run against a kind context, creates the Secret from `.env.prod`, applies `deploy/k8s/overlays/aws`, waits for every rollout and seeds demo data. It ends by printing the ALB address (it can take a couple of minutes to appear; check with `kubectl -n ticketbox get ingress`).

The services need to know their public address (CORS and links in emails), and that address exists only now. Run the script once more with it:

```sh
scripts/aws/deploy.sh --registry ... --bucket ... --public-url http://<alb address> --no-seed
```

Open `http://<alb address>`. Accounts and passwords are the same as in [kubernetes-local.md](kubernetes-local.md). The browser shows "Not secure" because the demo uses plain HTTP; that does not affect any feature.

## 9. Check it

- `kubectl -n ticketbox get pods`: everything Running, no restarts. If a PVC stays Pending, the EBS CSI add-on or its role is missing.
- If catalog or check-in uploads fail with an access error, check the Pod Identity association for the `storage-access` account and the bucket policy.
- If the gateway answers 502, check `kubectl -n ticketbox logs deployment/gateway`: the DNS resolver address must equal `kubectl -n kube-system get svc kube-dns`.
- Run the smoke check against the ALB: `APP_BASE_URL=http://<alb address> node scripts/smoke.mjs`.
- Payments use the MOCK provider: buy tickets, pay, and the order is confirmed without leaving the site.

## 10. Delete everything

Order matters, because leftovers keep billing and block the VPC from being deleted.

1. Run `scripts/aws/teardown.sh`. It deletes the Ingress (and so the ALB), the namespace (and so the EBS volumes) and the controller, in that order. Do the three steps by hand if you prefer: `kubectl delete ingress gateway -n ticketbox`, `kubectl delete namespace ticketbox`, `helm uninstall aws-load-balancer-controller -n kube-system`.
2. Confirm the ALB is gone in EC2 > Load Balancers and the EBS volumes are gone in EC2 > Volumes. Delete leftovers by hand.
4. Delete the node group, wait, then delete the cluster.
5. Delete the NAT gateway, then release its **Elastic IP**, then delete the VPC (the wizard-created subnets, route tables and endpoint go with it).
6. Empty and delete the S3 bucket; delete the seven ECR repositories (with their images).
7. Delete the IAM roles and the controller policy created above; delete CloudWatch log groups the cluster created, if any.
8. Check the Billing console the next day for charges.
