#!/usr/bin/env bash
# Deletes the local cluster, including its data.
set -euo pipefail
kind delete cluster --name ticketbox
