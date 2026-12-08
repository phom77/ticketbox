# container-deployment-readiness Specification

## Purpose
Keep the services and web image ready to run under a container orchestrator with several replicas, configured per environment.

## Requirements

### Requirement: Orchestrator health probes
Every application service SHALL answer liveness and readiness probes without authentication, and the public gateway MUST NOT expose them.

#### Scenario: Probe from inside the cluster
- **WHEN** a probe requests a service's liveness or readiness path without credentials
- **THEN** the service returns its health status

#### Scenario: Database unavailable
- **WHEN** a service cannot reach its database
- **THEN** readiness reports down and liveness stays up

#### Scenario: Public request
- **WHEN** a client requests an actuator path through the gateway
- **THEN** the gateway returns 404

### Requirement: Graceful shutdown
A service that is asked to stop SHALL stop accepting new requests and let requests in progress finish within the shutdown timeout.

#### Scenario: Rolling restart
- **WHEN** a service receives a termination signal while handling a request
- **THEN** that request completes before the process exits

### Requirement: Gateway portability
The web image SHALL contain the gateway routes and SHALL route to the services under both Docker Compose and Kubernetes using configuration only.

#### Scenario: Image run without a mounted configuration
- **WHEN** the web image starts with the resolver and upstream suffix of its environment
- **THEN** it serves the web application and routes API and WebSocket requests

### Requirement: Demo account passwords
A deployment SHALL be able to replace the documented password of all seeded demo accounts.

#### Scenario: Password supplied
- **WHEN** Identity starts with a demo account password of at least 8 characters
- **THEN** seeded accounts accept that password and reject the documented one

#### Scenario: Password absent
- **WHEN** Identity starts without it
- **THEN** account passwords are unchanged

#### Scenario: Password too short
- **WHEN** the supplied password is shorter than 8 characters
- **THEN** Identity fails to start with an explanatory message

### Requirement: Per-environment configuration
The repository SHALL provide separate development and production environment templates, and MUST NOT track real secrets.

#### Scenario: Incomplete production file
- **WHEN** the production check runs on a file with an empty or local default secret
- **THEN** it fails and names the variable without printing any value

#### Scenario: Local start without an environment file
- **WHEN** a developer runs Compose with no environment file
- **THEN** the stack starts with the local defaults

### Requirement: Replicated services
Any application service SHALL give the same observable results with several replicas as with one.

#### Scenario: Scheduled work
- **WHEN** two replicas of a service run
- **THEN** a due item takes effect once

#### Scenario: Waiting room across replicas
- **WHEN** a buyer is connected to one replica and admitted by another
- **THEN** the buyer learns of the admission without sticky routing

#### Scenario: Idle connection
- **WHEN** a waiting-room connection has no queue updates for longer than the gateway read timeout
- **THEN** heartbeats keep it open

### Requirement: Shared file storage
With object storage configured, a file accepted by one replica SHALL be readable by every replica of that service.

#### Scenario: Processing on another replica
- **WHEN** one replica accepts a guest list or artist biography and another processes it
- **THEN** processing succeeds

#### Scenario: Storage unavailable
- **WHEN** object storage cannot be reached during an upload
- **THEN** the upload fails with an error and no job is recorded
