# Task: implement the redesigned Organizer workspace (TicketBox)

You are continuing a multi-session redesign of TicketBox. The Admin workspace has been redesigned onto a new design system and is merged into main (PRs #61, #66, #76, #77). Your job is to bring the **Organizer workspace** (`/organizer/*`) onto the same design system and make its workflows complete, with real data end to end.

Repo: /home/dkhanh/Data/Projects/ticketbox. Read `CLAUDE.md` and `AGENTS.md` first; their rules are binding.

---

## 1. Inputs, in order of authority

1. **Our actual business workflows and data model.** These are defined by the code in `services/*` (Catalog: events, performances, venues and maps; Ticketing: stock, holds, orders, refunds, statements; Check-in: admission and guest lists; Identity: organizations, members, grants), `openspec/specs/`, `docs/product/organizer-workflow-audit.md` and `docs/product/organizer-concert-ux-feedback.md` (product-owner feedback, mandatory reading).
2. **The Admin design system as built.** Includes `DESIGN.md`, `frontend/src/app/tokens.css`, `frontend/src/components/ui/*` (AppShell, KpiCard, StatTile, BarChart, LineChart, DataTable, BulkActionBar, DateRangePopover, Stepper, Field, …) and the redesigned admin pages in `frontend/src/pages/admin/*` as worked examples.
3. **The organizer brief.** `/home/dkhanh/Data/Projects/ticketbox/.claude/worktrees/organizer-stitch-brief.md` holds the full screen and feature inventory (§3), design rules (§4), proposed navigation (§2) and known gaps (§6). Use it as the checklist of what every screen must do.
4. **Stitch mockups (reference only).** They are in `/home/dkhanh/Downloads/stitch_ticketbox_organizer_workspace_ui/`, 17 HTML exports (`<screen>/code.html`): organizer_dashboard, organizer_events_directory_empty, organizer_create_concert_step_1, organizer_schedule_venue_step_2, organizer_ticket_setup_choice, organizer_tickets_stock, organizer_map_starter, organizer_seat_map_editor, organizer_assign_seats, organizer_review_submit, organizer_live_performance, organizer_guests_comps, organizer_orders, organizer_reports_operations, organizer_reports_reconciliation, organizer_reports_statements, organizer_organization_settings.

### How to treat the mockups
- **They are a visual and layout reference, not a spec.** Don't copy them blindly. Where a mockup conflicts with the real workflow, the data model, permissions, the Admin design system or the rules below, the mockup loses.
- Stitch invents things. Drop or correct any of these:
  - fields, metrics, buttons or statuses our backend doesn't model;
  - fee, commission or payout figures;
  - hard-coded `$` or a single currency;
  - fake names and numbers;
  - text under 14px;
  - off-palette colours;
  - any feature listed as "not built" in brief §3.12, unless it gets built for real (see §4).
- **They don't cover every screen.** Missing ones include:
  - the populated events list and the event workspace overview/tabs;
  - performances and schedule changes;
  - event preview;
  - order detail;
  - refund requests;
  - members;
  - locked, no-organization and permission states;
  - loading, error and empty variants for most screens;
  - dialogs and confirmations;
  - mobile layouts.

  For each of these, first reuse the matching redesigned Admin screen or pattern (Admin orders, order detail, refunds, users, settings, and the event workspace are close analogues). If nothing fits, design it with existing `components/ui` components so it looks like it belongs to the same product.
- Copy the mockups into the repo at `docs/design/stitch/organizer/<screen>/code.html`, mirroring `docs/design/stitch/` for admin. Then render reference PNGs into `docs/design/screens/` with the same naming, and update the mapping in `docs/design/README.md`.

## 2. Visual consistency with Admin (non-negotiable)

- **Shell:** use the same AppShell. It has the top pill bar with More plus a switchable sidebar (DisplayPreferences); the opaque white top bar with a border; light and dark themes; workspace toasts.
  - Organizer nav (proposed in brief §2): Dashboard, Events (changes-requested count), Orders, Refunds (waiting count), Reports, with Members and Settings under More. The organization switcher goes in the top bar.
  - Retire the second "Concert" sidebar; event steps live inside the event page.
  - Retire `OperationsLayout` organizer mode once every route has moved (as was done for admin with AdminShell).
- **Page and type:**
  - white page background, cards with crisp 1px borders and soft elevation, clearly distinct nested boxes;
  - minimum 14px for any readable text, body 15px;
  - Mulish headings, Radio Canada body, Spline Sans Mono only for codes, IDs and digits.
- **Data display:**
  - bold, high-contrast table headers;
  - a single focus ring on search pills;
  - tasteful colour accents through `--tb-accent-*` and `--tb-chart-1..6` (not monotone grey or navy);
  - every chart shows concrete values (axes, labels, tooltips).
- **Layout:** workspace pages use the full width beside the navigation; only narrow form pages are capped. Dashboard grids use container queries so they work with and without the sidebar.
- **Tokens and copy:**
  - colours come only from tokens (the lint rejects raw colour literals);
  - all text goes through i18n in `src/i18n/{en,vi}/`;
  - no platform fee or commission figures anywhere;
  - format money per currency, never hard-code `$`.
- **Missing patterns:** if a pattern is missing, add it to `components/ui` first, then use it. The brief notes two: selectable option cards and a setup-checklist card. Don't fork admin components into organizer copies.
- **Retire dated UI:** native date inputs in report pickers, the hand-built sales chart, and browser `confirm()` for unsaved changes. Use DateRangePopover, BarChart/LineChart and a styled dialog instead.
- **Permissions:** the grants are EVENTS, FINANCE, MEMBERS and ADMISSION.
  - Without FINANCE the API omits money; the UI must handle that gracefully, never by showing zeros.
  - Locked screens must say which permission is missing and who can grant it.
  - The no-organization screen must offer a real next step. The apply flow needs an admin-issued token, so don't invent an "Apply" button.

## 3. Real data only

- **Every number, list, chart and status must come from the database** through the real service APIs. Don't hard-code, mock or "illustratively" fake data in the UI, and don't fall back to placeholder figures.
- If a screen needs data the seed doesn't have (e.g. events in every lifecycle and sales state, orders across dates, refunds in each state, statements, guests, members with different grants, multi-date performances, check-ins), **add it to the seed scripts**. Use `scripts/seed/` and service-owned seed or migration paths; follow how they already work. The data must be realistic, and good enough for every screen and state to be demonstrated against a running stack.
- Test fixtures (`scripts/design/fixtures/*.mjs`, Vitest mocks) can mock HTTP for screenshots and tests. They must mirror the real API response shapes exactly.

## 4. Missing backend support: ask first, then build

1. **Audit first.** Before building any screen, check its needs against the real APIs (`src/api/management/*`, service controllers, `docs/api.md`). Produce one consolidated list of gaps. For each gap, give:
   - what's missing;
   - the owning service;
   - the proposed endpoint, field or table;
   - whether it needs a Flyway migration, a contract change in `contracts/`, or touches stock, hold, quota, order or payment guarantees;
   - your recommended answer.

   Known candidates from the brief:
   - KPI period-over-period deltas for organizers (today only the admin API has the comparison);
   - sold/capacity in the events list;
   - organizer order and attendee CSV export;
   - duplicating an event;
   - adding a single guest;
   - organizer notifications;
   - member deactivation;
   - non-VND pricing;
   - the events list showing both badges (lifecycle and sales; the API returns both).

   Payouts stay out of scope unless the user says otherwise; "finance" means live sales reports plus settlement statements.
2. **Send the list to the user as one grouped question batch**, with a recommended answer for each item, and wait for the reply. Frontend work that needs no new backend can start in parallel.
3. **Then implement the approved backend changes too.** Follow `services/AGENTS.md` and the service layering (ArchitectureTest). Rules:
   - add new Flyway migrations, never edit released ones;
   - add tests;
   - add an nginx route in `infra/nginx/gateway.conf` for new paths;
   - add i18n keys;
   - update `docs/api.md` when it applies.

   Substantial behaviour or contract changes go through OpenSpec (`openspec/changes/`, `openspec validate <id> --type change --strict`), with proposals reviewed in the same question batch.

## 5. Delivery workflow (how this user works)

- Follow `docs/engineering/agent-workflow.md`.
- **Start with a plan.** Before writing code, send one message containing:
  - the screen-by-screen plan, each screen marked with the mockup it uses, the Admin pattern it reuses, or "new composition";
  - the backend gap list and questions from §4;
  - the proposed PR breakdown;
  - the planned agent count and review level.

  After the user answers, work autonomously. Don't ask for approval per PR; ping only for major blockers (changes to stock, hold, quota or order guarantees, contracts, data ownership, released migrations, architecture conflicts, or failures that persist).
- **Branching:**
  - create an integration branch from main (e.g. `redesign/organizer-ui`);
  - one PR per change into it, merged once CI is green;
  - a final PR into main for the user to test; **don't merge that one unless the user asks**.
  - Suggested waves:
    1. shell, nav, permission states and seed data;
    2. dashboard, events list, create-event wizard;
    3. event workspace (performances, tickets and stock, map editor and seat assignment, review and submit, live and guests);
    4. orders, refunds, reports and statements;
    5. members and settings, then legacy cleanup.
- **Work in git worktrees** under `.claude/worktrees/`. Don't touch the user's main checkout branch or their Docker stack (for real-stack checks, use an isolated Compose project, as `scripts/e2e/run.ps1` does).
- **Right-size agents:**
  - Sonnet agents build, grouped by the files they touch, not one per issue;
  - use an Opus review only for risky backend work (migrations, contracts, stock, orders, payments, security);
  - UI polish gets one combined review at the end.
- **Commits:**
  - short conventional messages, `type(scope): summary`;
  - **never add Co-Authored-By or any AI/Claude attribution** to commits or PRs;
  - never commit `.claude/`, `.env`, `.artifacts/`, node_modules (agents have done this before, so check each PR's file list), credentials or dumps;
  - leave the user's unrelated local changes alone (`docs/development.md`, `scripts/seed/bulk.mjs`).
- **Verify each change:**
  - `npm --prefix frontend run lint`, `npm --prefix frontend test` and the build;
  - for backend changes, the service's `./mvnw -f services/<svc>/pom.xml verify` (or `scripts/mvnw-docker.sh`);
  - screenshots via `node scripts/design/screenshot.mjs` in light and dark at desktop and narrow widths, compared against the reference mockup or the Admin analogue. Screenshot only what you actually inspect; don't use screenshots as report filler.
  - Before the final PR, do a real-stack walkthrough on seeded data, so every screen shows database data.
- Keep the user's email and personal details out of anything sent externally.

## 6. Definition of done

- Every organizer route in brief §3 renders in the new shell, covering loading, empty, error, locked and FINANCE-less states. Legacy organizer CSS and components are removed.
- Every figure on every screen traces to a database value, and the seed covers every state.
- Approved backend gaps are implemented with tests. Unapproved ones are absent from the UI, not faked.
- Light and dark both work; text is never below 14px; nothing hard-codes currency; no fees appear anywhere.
- The final PR into main has a summary, a UI review checklist per screen, the remaining gaps, and before/after screenshots of key screens.

Start by reading the inputs in §1, then reply with the plan and the question batch from §5. Don't write code before that.
