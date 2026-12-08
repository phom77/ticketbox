# Scheduled work audit (task 4.3)

Question for every job: can two replicas cause a duplicate or conflicting effect? Identity has no
scheduled job.

Verdicts: **safe** (an existing guarantee prevents it), **per replica** (must run on every replica),
**fixed** (changed by this task).

## Catalog

| Job | Protection | Verdict |
| --- | --- | --- |
| `ArtistBioJobService.recoverStalledJobs` | `@SchedulerLock artistBioRecovery` (at most 5m, at least 5s) was inert: no `@EnableSchedulerLock` or `LockProvider`. Added both; the `shedlock` table already exists (V1). Starting a job also needs a row lock on a `PENDING` job. | fixed |
| `CatalogPublisher.publish` | Both receivers take an advisory lock and ignore versions they already applied; the acknowledgement only moves forward. A second POST has no effect. | safe |
| `CatalogPublisher.stock` | Upserts the latest Ticketing stock into a read projection. Overlapping runs can leave an older number until the next run (2s). | safe |
| `PerformancePublisher.publish` | Claims each version by moving its retry time in one conditional update; older versions are sent first. | safe |
| `ConcertPublicationSchedule.releaseDue` | Row lock on the concert or performance, then the review state is read again; only `SCHEDULED` releases. | safe |
| `SalesPauseDoorsResume.resumeDue` | Row lock on the performance, then the pause is read again; a closed pause is left alone. | safe |
| `EventDisruptionDispatch.dispatch` | No claim, so both may call Ticketing. Ticketing records the operation by id (`ON CONFLICT DO NOTHING`); `dispatched_at` is set once. | safe |
| `PerformanceDisruptionDispatch.dispatch` | `FOR UPDATE SKIP LOCKED` claim with a 15s retry lease. | safe |

## Ticketing

| Job | Protection | Verdict |
| --- | --- | --- |
| `EventPublicationRecovery.recover` | `@SchedulerLock eventPublicationRecovery` (at most 2m, at least 5s), enabled. | safe |
| `OrderExpiryWorker.expire` | Order row lock, then status and expiry are checked again. | safe |
| `HoldCleanupWorker.cleanup` | Purchase guard row lock, then holds are read again. | safe |
| `PerformanceHoldSchedule.expire` | Buyer lock, then the current hold is read again. | safe |
| `TicketTransferExpirySchedule` | Order row lock, then only a `PENDING` offer expires. | safe |
| `ReminderSchedule` | One `remote_reminder_dispatches` row per concert and buyer; only the insert publishes. | safe |
| `RefundRequestHandoffSchedule` | Fixed Payment action id per request (Payment replays it); the case is attached under the order lock. | safe |
| `EventDisruptionSchedule.process` | Notices and refund work are inserted with `ON CONFLICT DO NOTHING`; refunds use a fixed action id; `finish` never reopens resolved work. | safe |
| `PerformanceAvailabilityPublisher.publish` | Sweep claims with `SKIP LOCKED` and an advisory lock; Catalog ignores old versions. | safe |
| `PaymentIntentDispatcher.dispatch` | `FOR UPDATE SKIP LOCKED` claim with a lease. | safe |
| `TicketPublisher.publish` | Check-in ignores ticket versions it already applied; the delivered version only moves forward. | safe |
| `WaitingRoomService.createDueQueueSnapshots` | Draw, admission and presence removal are atomic Redis scripts with shared capacity and rate budgets; the adaptive mode also takes a Redis lease. | safe |
| `QueueRealtimeService.publishUpdates` | Sends only to sockets held by this replica. | per replica |
| `QueueMetrics.sample` | Gauges of this replica. | per replica |
| `PaymentWorkflowMetrics.sample` | Gauges of this replica. | per replica |

## Check-in

| Job | Protection | Verdict |
| --- | --- | --- |
| `GuestListImportScheduler.importAvailableFiles` | `@SchedulerLock guestListImportScheduler` (at most 10m, at least 5s), enabled. The run only claims files and starts jobs asynchronously. | safe |
| `AdmissionPublisher.publish` | Ticketing marks a ticket used only while it is `VALID`. | safe |

The admin endpoint `POST .../batch-jobs/guest-list-import/run` runs the same scan without the
scheduler lock. It is safe because each file must be claimed before it is imported: an atomic move on
disk, or a conditional claim marker followed by a move in object storage. The loser logs the failed
claim and records no batch.

## Payment

| Job | Protection | Verdict |
| --- | --- | --- |
| `PaymentSchedule.results` | `SKIP LOCKED` claim with a 1m lease; the acknowledgement checks the owner. | safe |
| `PaymentSchedule.queries` | `SKIP LOCKED` claim with a 2m lease; the result checks the owner. | safe |
| `PaymentSchedule.reconciliation` | No claim. Ticketing keeps only a newer revision; the delivered revision only moves forward. | safe |
| `PaymentSchedule.refundResults` | No claim. Ticketing locks the order and returns early for a result it already applied. | safe |
| `PaymentMetrics.metrics` | Gauges of this replica. | per replica |

## Notification

| Job | Protection | Verdict |
| --- | --- | --- |
| `DeliverySchedule.deliver` | `SKIP LOCKED` claim with a 2m lease, renewed before sending. | safe |
| `DeliverySchedule.resetMail` | Identity hands out each password reset and organizer link with a `SKIP LOCKED` lease. | safe |
| `NotificationMetrics.sample` | Gauges of this replica. | per replica |

## Limits

"Safe" means no duplicate business effect. Jobs without a claim can still send the same request from
two replicas, and email delivery stays at-least-once if a replica stops between sending and recording,
as with one replica.
