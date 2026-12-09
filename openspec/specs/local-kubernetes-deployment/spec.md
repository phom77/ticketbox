# local-kubernetes-deployment Specification

## Purpose
Run the whole system on a local Kubernetes cluster, scale it and recover it.

## Requirements

### Requirement: One-command local deployment
The repository SHALL provide a command that creates a local cluster, builds and loads the images, deploys every component and seeds demo data, and a command that removes the cluster.

#### Scenario: Fresh machine state
- **WHEN** the deploy command runs with no existing cluster
- **THEN** every workload becomes ready and the web app answers on `http://localhost:18091`

#### Scenario: Repeated run
- **WHEN** the deploy command runs again on the existing cluster
- **THEN** it applies the changes without recreating the cluster or losing data

### Requirement: Secrets stay out of the repository
The manifests SHALL contain no secret values; secrets SHALL be created from a local environment file.

#### Scenario: Missing environment file
- **WHEN** the deploy command cannot read the environment file
- **THEN** it stops with a message naming the file and creates no workloads

### Requirement: Only the gateway is reachable from the host
The cluster SHALL publish the gateway only, on the loopback address of the host.

#### Scenario: Internal endpoints
- **WHEN** a client on the host requests an `/internal` or `/actuator` path through the gateway
- **THEN** it receives not found

### Requirement: Services scale and recover
Each application service SHALL be able to run with two replicas, and SHALL recover from the loss of a pod without manual action.

#### Scenario: Pod deleted
- **WHEN** one of two replicas of a service is deleted
- **THEN** requests keep succeeding and a replacement becomes ready

#### Scenario: Rolling restart
- **WHEN** a service with two replicas is restarted by rolling update
- **THEN** requests sent during the update succeed

### Requirement: Data survives restarts
Database, queue, broker and stored-file data SHALL survive the restart of their pods.

#### Scenario: Database pod restarted
- **WHEN** a database pod is deleted and recreated
- **THEN** previously created accounts and orders are still present

### Requirement: Manual guide
The repository SHALL document each deployment step as individual commands, with how to inspect pods, logs and events when a step fails.

#### Scenario: Following the guide
- **WHEN** a reader runs the documented commands in order
- **THEN** the result matches the one-command deployment
