#!/usr/bin/env bash
# Removes TicketBox from the EKS cluster in the right order, so the ALB and the EBS volumes are deleted
# before you delete the cluster. It does not delete the cluster, VPC, ECR, S3 or IAM resources: see
# docs/aws-eks-demo.md, section "Delete everything".
# Usage: scripts/aws/teardown.sh [--yes]
set -euo pipefail

yes=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --yes) yes=1; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

context=$(kubectl config current-context)
case "$context" in kind-*) echo "kubectl points at $context, not an EKS cluster" >&2; exit 1 ;; esac
echo "This deletes the ticketbox namespace (all data), its load balancer and its volumes in: $context"
if [[ $yes -ne 1 ]]; then
  read -r -p "Type the word delete to continue: " answer
  [[ "$answer" == "delete" ]] || { echo "Cancelled"; exit 1; }
fi

# The load balancer controller removes the ALB when the Ingress is deleted, so this must go first.
kubectl -n ticketbox delete ingress gateway --ignore-not-found --wait=true --timeout=300s
# Deleting the namespace deletes the volume claims, and the gp3 class releases the EBS volumes.
kubectl delete namespace ticketbox --ignore-not-found --wait=true --timeout=600s
kubectl delete storageclass gp3 --ignore-not-found
helm uninstall aws-load-balancer-controller -n kube-system 2>/dev/null || true

echo "Kubernetes resources are gone. Still to do by hand: node group, cluster, NAT gateway and its Elastic IP,"
echo "VPC, S3 bucket, ECR repositories, IAM roles and policies. Check EC2 > Volumes and Load Balancers are empty first."
