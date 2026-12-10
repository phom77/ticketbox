# Frontend conventions

> Workspace screens (Admin, Organizer, Staff) follow [DESIGN.md](../DESIGN.md) and the
> `src/components/ui` library with `--tb-*` tokens. The Audience (buyer) pages are a separate
> design system, described here. The two never share tokens, components or class names.

## Audience design system

The Audience UI follows the Google Stitch mockups (`stitch/audience/*`, renders in `docs/design/screens/audience_*.png`): a black utility strip, a cobalt header with a segmented search bar, 4px corners, uppercase tracked section headings, a dark footer, Inter body text and Plus Jakarta Sans headings.

- **Scope.** `useAudienceSurface` (in `hooks/useThemePreference.ts`) sets `data-surface="audience"` and `data-theme="light|dark"` on `<html>` while a buyer layout is mounted and removes the surface on unmount. Portalled dialogs and toasts inherit the tokens from `<html>`. Workspaces never set the surface.
- **Tokens.** `src/app/audience.css` holds the `--aud-*` variables, copied from the mockup Tailwind config (light and dark palettes, radii, gutters, type scale), plus derived roles (card, divider, selected, focus ring, skeleton, QR). It is the only buyer file that may contain colour literals (`scripts/check-colors.mjs`). Buyer code uses `var(--aud-*)` only, and the `aud-<scale>` utility classes (for example `aud-headline-lg`).
- **Fonts.** Self-hosted woff2 in `public/fonts/audience/` (Inter, Plus Jakarta Sans, Spline Sans Mono; latin, latin-ext and vietnamese) with `font-display: swap`. Icons come from `lucide-react`.
- **Components.** `src/components/audience/` (`import … from 'components/audience'`): `AudButton` classes (`aud-button`, `-primary`, `-secondary`), `EventCard` (`data-variant` standard, hero, row), `OptionCard`, `PageHeader`, `Card`, `ListItem`, `SegmentedControl`, `Callout`, `Badge`, `BuyerState`, `ResultPanel`, `OrderSummary`, `StickyActionBar`, `TicketPass`, `AuthCard`, `PosterFallback`, `Dialog`, and the shell parts `AudMasthead`, `AudHeader`, `AudBar`, `AudFooter`, `AudWordmark` and `AudThemeToggle`. Buyer code must not import `components/ui` or use `--tb-*`, `--buyer-*` or the old legacy variables; check with `grep -rn "components/ui\|--tb-" src/components/audience src/pages/public src/pages/customer`.
- **Rules.** Minimum text 14px, interactive controls at least 44px with a visible focus ring, no fees (prices are all-in, via `formatPrice`), brand written "ticketbox" in lowercase, all text through the i18n catalogs (`en` and `vi`), light and dark both supported.

## Pages and shells

- `PublicLayout` is the buyer shell: one cobalt header (wordmark, category mega-menu, language, theme, account), the segmented search bar on home and the catalogue only, and the dark footer. `BookingHeader` uses the minimal `AudBar`. `AuthLayout` has no header: a centred split card with small language and theme controls at the top-right. Purchase steps show `PurchaseProgress` and `HoldTimer`.
- The page banner (`AudMasthead`) holds the header, which sticks to the top and publishes `--public-header-height` for anchors and sticky panels. Booking steps use a plain `div` bar so they have no page banner landmark.
- One primary action per region. Use `StickyActionBar` for the total and action on narrow purchase screens. Announce meaningful state changes, not every timer tick.
- Keep empty, filtered-empty and failed requests distinct and give each its next action (`BuyerState`, `ResultPanel`).
- Discovery: the homepage shows featured and upcoming events; `/events` is the searchable catalogue with the total from Catalog. Language and theme sit in the header from 761 CSS px and inside the account disclosure below that.

## Buyer shell and shared building blocks

- **Header search.** `HeaderSearch` has three parts: Where (city or venue), When (date presets or a calendar range in a disclosure) and What (the `Find events` combobox). Where and What join into `q`; When writes `date`, `from` and `to`. Suggestions use the ARIA combobox pattern with grouped options; Escape closes the list before it closes the mobile panel. Do not add filters to the header that Catalog does not apply.
- **Category menu.** `CategoryNav` and `CategoryPanel` (`components/layout/CategoryMenu.tsx`): each category opens a dark panel with popular genre tiles, all genres and a See all link, built from the classification taxonomy and discovery facets only. "All events" stays a plain link. Show the search bar only where `showsHeaderSearch(pathname)` says so.
- **Width.** Use `var(--aud-content-width)` for centred content and `var(--aud-page-outer)` for padded border-box blocks; never a fixed rem cap on a page body.
- **Theme.** `useThemePreference` holds the device-wide light/dark choice for both layouts.
- **Purchase progress.** Put `PurchaseProgress` at the top of each purchase step (Choose date, Tickets, Checkout, Done). It renders "Step n of 4" and marks the current step with `aria-current="step"`.
- **Hold timer.** Use `HoldTimer` for the one deadline of a step. It keeps the `role="timer"` silent and announces the warning and expiry once.
- **All-in price.** ticketbox charges no service fees. Format amounts with `formatPrice`, show the lowest price as `PriceFrom` and place `AllInPriceNote` next to totals. Do not add a fee breakdown.
- **Loading and states.** Use `CardGridSkeleton`, `DetailSkeleton` or `PanelSkeleton` from `components/audience` for first loads and `BuyerState` for messages with an optional next action; errors are alerts. The workspace has its own copy in `components/feedback/Skeleton`.
- **Event data.** Use `EventView` (`features/event/eventView.ts`) for event context in buyer pages, `purchasePaths` for routes, and `loadConcertView` when a legacy order or ticket needs Catalog details.
- **Order outcome.** Decide what a buyer can do with an order through `resolveOrderOutcome` and poll with `pollOrderOutcome`. Keep the copy in `customer:orderOutcome_*`.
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
