# event-summaries Specification

## Purpose
TBD - created by archiving change audience-redesign. Update Purpose after archive.

## Requirements

### Requirement: Batch read of event summaries

Catalog SHALL provide a public read-only endpoint that returns title, translations, poster and classification for up to 50 published events by id.

#### Scenario: Wallet needs posters

- **WHEN** the web app requests summaries for the events of a page of orders
- **THEN** it receives one entry per published event and nothing for unknown or unpublished ids

#### Scenario: Too many ids

- **WHEN** a request carries more than 50 ids
- **THEN** Catalog rejects it with a validation error
