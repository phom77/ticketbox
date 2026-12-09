# Frontend conventions

> Workspace screens (Admin, Organizer, Staff) follow [DESIGN.md](../DESIGN.md) and the
> `src/components/ui` library. This file covers the buyer-facing pages.

Buyer pages use the same `--tb-*` tokens (`src/app/tokens.css`), the `src/components/ui` library and the same light and dark themes as the workspaces. Colours, type, radius, shadows and spacing come from tokens; `npm run lint` fails on a new literal colour (`scripts/check-colors.mjs`, baseline in `scripts/color-baseline.json`). Every string goes through the i18n catalogs (`en` and `vi`), money is formatted in the data's own currency and prices are all-in.

## Tokens and type

- Use the `--tb-*` tokens listed in [DESIGN.md](../DESIGN.md): `--tb-surface` for the page, `--tb-card-bg` with `--tb-card-border` for cards, `--tb-inset-bg` for insets, `--tb-primary` for the one primary action, `--tb-on-surface` and `--tb-on-surface-variant` for text, and the `--tb-tone-*` pairs for status.
- Headings use `--tb-font-display` (Mulish; the `h1`, `h2` and `h3` rule at the end of `app.css` sets it for every page) and body text uses `--tb-font-body` (Radio Canada, which covers Vietnamese). Do not set another face.
- Minimum text size is 14 px (`--tb-text-body-sm`), including chips and seat tiles. Interactive controls are at least 44 px tall and wide, show a visible focus ring, and wrap instead of overflowing in Vietnamese at 320 px.
- Legacy buyer names (`--ink`, `--surface`, `--surface-2`, `--line`, `--muted`, `--cream`, `--coral`, `--coral-light`, `--violet`, `--buyer-primary-hover`, `--buyer-warning-*`, `--buyer-danger-*`, `--buyer-success-text`, `--buyer-skeleton*`) remain only as a bridge at the end of `tokens.css` for the workspace and shared stylesheets that still read them. New styles do not use them.

## Pages and shells

- `PublicLayout` is the buyer shell (header search, browse row, account menu, footer) and `AuthLayout` frames sign-in, registration and recovery. Both set `data-theme` on `<html>`. Purchase steps use `BookingHeader` with `PurchaseProgress` and `HoldTimer`.
- Compose pages from `components/ui`: `EventCard`, `OptionCard`, `PageHeader`, `Card`, `ListItem`, `SegmentedControl`, `Callout`, `Badge`, `BuyerState`, `ResultPanel`, `OrderSummary`, `StickyActionBar`, `TicketPass`, `AuthCard`, `PosterFallback` and `Dialog`. Page stylesheets (`discover.css`, `EventDetail.css`, `wallet.css`, `PurchaseCheckout.css`, `TicketSelection.css`, `WaitingRoomPage.css`) hold only layout that no component covers.
- One primary action per region. Use `StickyActionBar` for the total and action on narrow purchase screens; it stays in the page flow on short viewports. Announce meaningful state changes, not every timer tick.
- Keep empty, filtered-empty and failed requests distinct and give each its next action (`BuyerState`, `ResultPanel`).
- Discovery: the homepage shows featured and upcoming events; `/events` is the searchable catalogue with the total from Catalog. Language and theme sit in the header from 761 CSS px and inside the account disclosure below that.

## Buyer shell and shared building blocks

- **Header search.** `HeaderSearch` has three parts: Where (city or venue), When (date presets or a calendar range in a disclosure) and What (the `Find events` combobox). Where and What join into `q`; When writes `date`, `from` and `to`. Suggestions use the ARIA combobox pattern with grouped options (recent searches, events, venues); Escape closes the list before it closes the mobile panel. Do not add filters to the header that Catalog does not apply.
- **Browse row.** `.public-browse` links to catalogue views Catalog supports. Mark the current view with `aria-current="page"`. It scrolls horizontally on narrow screens.
- **Theme.** `useThemePreference` holds the device-wide light/dark choice for both layouts; `PublicLayout` and `AuthLayout` set `data-theme` on `<html>` so portals follow it. New buyer styles use `--tb-*` directly and the components in `components/ui` (see the buyer rows in `DESIGN.md`: `TicketPass`, `ResultPanel`, `StickyActionBar`, `OrderSummary`, `PosterFallback`, `AuthCard`). The shared shell, logo, button and field rules that still use legacy class names sit in the last block of `src/app/app.css`.
- **Purchase progress.** Put `PurchaseProgress` at the top of each purchase step's `.purchase-header` (Choose date → Tickets → Checkout → Done). It renders the `.purchase-step` label "Step n of 4" and marks the current step with `aria-current="step"`. Status pages pass `step` to `CheckoutStatusPanel`.
- **Hold timer.** Use `HoldTimer` for the one deadline of a step. It formats `h:mm:ss` from one hour, keeps the `role="timer"` silent and announces the warning (2 minutes by default) and expiry once through its status message. Pass `expiredMessage=""` when the page already announces expiry with its own alert and next action.
- **All-in price.** TicketBox charges no service fees. Format amounts with `formatPrice`, show the lowest price as `PriceFrom` ("From ₫X"), and place `AllInPriceNote` ("Price includes all fees") next to totals. Do not add a fee breakdown.
- **Loading and states.** Use `CardGridSkeleton`, `DetailSkeleton` or `PanelSkeleton` for first loads; each has one status label and stops animating with reduced motion. Use `BuyerState` (`tone` = `loading`, `empty`, `error`) for messages with an optional next action; errors are alerts.
- **Event data.** Use `EventView` (`features/event/eventView.ts`) for event context in buyer pages, `purchasePaths` for detail, waiting-room and selection routes, and `loadConcertView` when a legacy order or ticket needs Catalog details. Performance orders and tickets carry their own date and venue.
- **Order outcome.** Decide what a buyer can do with an order through `resolveOrderOutcome` and poll with `pollOrderOutcome`. Map outcomes to page screens in the page; keep the copy in `customer:orderOutcome_*`.
- **Not found.** Unknown URLs render `NotFoundPage` inside `PublicLayout`; keep the address and offer the role home and the catalogue.

## Maintenance

- Public and customer pages use `PublicLayout`; the Admin workspace uses `AdminShell`; organizer and staff use `OperationsLayout`.
- Reuse existing modal, toast, image, seat-map and admin controls.
- Keep responsive layouts, keyboard focus and meaningful disabled/error/loading states.
- Format locale-sensitive currency and dates with `Intl`.
- Run frontend lint/build and review visible UI at desktop, tablet and mobile sizes.

## Operations workspace

The Admin and Organizer workspaces use the available width beside the sidebar. Keep filters close to the records they control. Place contextual actions beside their record and let wider screens show the directory and editor together. Allow tables to scroll within their own region at narrow widths.

The workspace follows the browser color preference on first use and remembers an explicit light or dark choice on the device. Use the scoped palette in `src/app/operations.css` for surfaces, text and borders. Use its semantic tokens for selection, focus and status. Workspace text uses a 16px base with 15px table cells and controls. Verify contrast and visible focus in both themes.

Control sizing uses two heights from `src/app/operations.css`: `--ops-control-height` (2.75rem) for buttons, inputs and selects, and `--ops-control-height-compact` (2.25rem, add `ops-compact`) for row actions. Use the `--ops-space-*` scale for gaps. Reuse `ops-toolbar` with `ops-search` for filter rows, `ops-segmented` for tab filters and `ops-empty` for empty states. Both navigation rails share `--ops-header-height` so their toggles and dividers align.

Use `WorkspaceSelect` for finite options in the workspace and `ConcertPicker` for concert search. Use `ClassificationPicker` for an event's category (radio group), main genre (searchable combobox over the category's genres) and up to three additional genres (multi-select combobox with removable chips); it follows the ARIA list-autocomplete pattern and works with the keyboard alone. Use `DateTimePicker` (through `PerformanceDateTimeField`) for workspace dates and times, and label the time zone next to the value; use `MultiDatePicker` to choose several days. Native date inputs remain acceptable for buyer filters and report ranges.

The seating map editor (`PerformanceLayoutEditor`) uses grouped icon tools with tooltips, a collapsible properties panel and a full-screen mode (a dialog that covers the app chrome, uses the Fullscreen API when available and leaves with Esc). Curved shapes are stored as ordinary point lists: arc sections and smoothed outlines are generated by `features/performance/layoutCurves.ts`, so the buyer map and Catalog validation (at most 128 points, simple polygons) need no changes.

## Ticket setup terminology and inputs

- Organizers see an offer as a **Ticket type** (Loại vé) and an inventory group as a **Stock pool** (Nhóm chỗ), or **Seat pool** (Nhóm ghế) for numbered seats. API, storage and code keep `offer` and `group`; do not show those words in the UI.
- Every price an organizer or admin types uses `MoneyInput` (whole VND, thousands separators, ₫ unit). A test fails if a raw `type="number"` price input appears under `pages/organizer` or `pages/admin`. Format prices shown in summaries with the shared VND formatter.
- Sale windows are chosen with the presets in `features/performance/saleWindowPresets.ts` (Whole sale period, Early bird, Final days, Starts later, Custom). Presets compute times in the venue timezone, stay inside the performance sale window and show a one-line summary.
- A map without a layout starts from the guided picker (saved templates, starter layouts, General admission without a map, Blank canvas). Each import has a sample file and a "File format" disclosure; errors name the line and column.
