# Design

## Response

`{timezone, from, to, groupBy, generatedAt, eventsByLifecycle, performancesByStatus, totals, series}`

- `eventsByLifecycle`: current snapshot, each event once, by the directory status (the highest-priority status of its
  performances): `DRAFT, IN_REVIEW, CHANGES_REQUESTED, SCHEDULED, ON_SALE, SOLD_OUT, PAST, CANCELLED`. An event
  without performances is `DRAFT`. All keys are always present.
- `performancesByStatus`: the same states per performance (status, latest review and schedule).
- `totals`: `events`, `performances`, `organizationsWithPublishedEvent` (organizations owning an event with a
  performance that left draft), `upcomingPerformances.next7Days|next30Days` (starting from now, not draft,
  cancelled or completed). Totals are not limited by `from`/`to`.
- `series`: one zero-filled point per bucket of the period: `eventsCreated` (event creation time),
  `eventsPublished` (first sale snapshot of any of the event's performances, or release of a legacy concert review;
  an event counts once), `performancesStarting` (start time of performances that are not draft or cancelled).
  Weekly buckets start on Monday; the first bucket counts only the days inside the period.

## Query design

One aggregate query per figure. Status counts wrap the existing directory SQL in `GROUP BY`. The series is one
`UNION ALL` of three moment sources grouped by `date_trunc` in the reporting zone. Tables are small and indexed by
primary key on the publication join, so no index or migration is added.

## Security and errors

`/api/admin/**` already requires the Admin role. A reversed or over-366-day period, an unparsable date or an unknown
`groupBy` returns 400. Responses are `Cache-Control: no-store`.
