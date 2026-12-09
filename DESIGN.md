# TicketBox design system

The workspace design system for Admin (then Organizer and Staff) screens. It is based on the Stitch
mockups in `docs/design/stitch/` (rendered references in `docs/design/screens/`), adapted to what
TicketBox actually does. The mockups are a reference, not a specification: where they conflict with the
product (fees, single currency, missing mobile layouts), `docs/design/README.md` records the decision.

Live reference: sign in as an admin and open `/admin/design-system`. Every token and component below is
rendered there in light and dark themes.

## Principles

1. **Operational clarity first.** Each screen answers "what needs my attention, and what do I do next?"
   Queues show counts and age; risky actions show their impact before confirmation.
2. **One library.** Pages compose `frontend/src/components/ui`. A pattern a page needs that the library
   lacks is added to the library (and to `/admin/design-system`) first, then used.
3. **Tokens, never values.** Colours, type, radius, shadows and spacing come from `--tb-*` tokens, so
   light and dark themes and future rebrands change in one file.
4. **Crisp surfaces, purposeful colour.** A white page, cards with a clearly visible 1px border and a soft
   shadow, and a small accent palette for icon chips and data. Status keeps its semantic tones; accents
   never carry status meaning.
5. **Accessible by construction.** Components own their ARIA roles, keyboard behaviour and focus
   management. Status is never colour alone: badges carry text, charts carry a hidden data table.
6. **Every currency is first-class.** Format money with the order's or event's own currency code through
   `Intl.NumberFormat`; never assume VND or USD. (The shared `currency` formatter in `data/formatters.ts`
   is VND-only today; a currency-aware helper lands with the first migrated page.)

## Tokens

Defined in `frontend/src/app/tokens.css` and exposed to Tailwind through `@theme inline`. Light values
are on `:root`; dark values on `[data-theme='dark']`, which the shell sets from the user's theme choice.

| Group | Tokens | Use |
| --- | --- | --- |
| Brand | `--tb-primary`, `--tb-on-primary`, `--tb-primary-container`, `--tb-on-primary-container` | Primary actions, selected navigation, focus |
| Accents | `--tb-accent-{green,orange,teal,violet,blue}`, `-container` (soft tint) and `--tb-on-accent-*-container` (text on the tint, 4.5:1 or better); `--tb-secondary*` (olive), `--tb-tertiary*` (coral) | KPI and icon chips (`KpiCard accent`), supporting data. Not for status |
| Status | `--tb-success*`, `--tb-warning*`, `--tb-error*`; `--tb-tone-{success,warning,danger,info,neutral}-{bg,fg}` | Badges, callouts, validation |
| Surfaces | `--tb-surface` (page, white in light), `--tb-surface-container-{lowest,low,,high}`, `--tb-inverse-surface`; `--tb-card-bg`, `--tb-card-border`, `--tb-inset-bg`, `--tb-inset-border`, `--tb-table-header-bg` | See "Surfaces and nesting" |
| Text and lines | `--tb-on-surface`, `--tb-on-surface-variant`, `--tb-outline` (control borders), `--tb-outline-variant` (card borders), `--tb-divider` (row separators inside a card) | Body, secondary text, borders |
| Derived | `--tb-fill-{faint,subtle,muted,strong}`, `--tb-hover-bg`, `--tb-selected-bg`, `--tb-focus-ring`, `--tb-header-bg` | Interaction states; follow the theme automatically |
| Charts | `--tb-chart-{1..6}` (navy, green, orange, teal, violet, amber), `--tb-chart-track`; legacy `--tb-chart-{primary,olive,olive-soft,coral,coral-soft,amber}` | Series colours, in this order. `BarChart` picks them by position |
| Type | `--tb-font-{display,body,mono}`; `--tb-text-{display-lg,headline-lg,headline-md,title-md,body-md,body-sm,label-lg,label-md,label-sm,mono-sm}` (+ `--line-height`, `--letter-spacing`, `--font-weight`) | Mulish headings, Radio Canada body, Spline Sans Mono for IDs and codes only |
| Shape | `--tb-radius-{sm,,md,lg,xl,full}` (6/8/12/16/20/pill) | Controls 8, cards 16, pills full |
| Elevation | `--tb-shadow-{card,panel,popover,primary}` | Cards, menus, dialogs, primary button |
| Space | `--tb-gutter-{xs,sm,md,lg,xl}` (4/8/16/20/24), `--tb-section`, `--tb-page-margin`, `--tb-page-narrow` (full-width pages are not capped), `--tb-control-height` | Layout rhythm |
| Motion | `--tb-duration-{state,enter,exit}`, `--tb-ease-*` | Transitions; respect `prefers-reduced-motion` |

Legacy pages rendered inside the new shell pick up the palette through a bridge in `tokens.css`
(`.tb-shell { --ink: …; --coral: … }`). That bridge is temporary and is removed after migration.

## Surfaces and nesting

The page canvas is white (dark theme: deep navy). Every grouping obeys one rule so containers never blend:

| Level | Look | Token / component |
| --- | --- | --- |
| Page | White, no border | `--tb-surface` |
| Card on the page | White (`--tb-card-bg`) + 1px `--tb-card-border` + `--tb-shadow-card` | `Card`, `KpiCard`, `FilterBar`, `DataTable` block |
| Inset inside a card | Tinted (`--tb-inset-bg`) + 1px `--tb-inset-border`, no shadow | `Card inset`, `StatTile`, inset `ListItem`, `Pagination` |
| Table or tile inside an inset | Back to card white with its own border; header row on `--tb-table-header-bg` | `DataTable`, `StatTile` (flipped automatically) |

Never put a white box on a white card or a tinted box on a tinted inset without a border and the tone
flip above. Dark theme follows the same hierarchy: page darkest, card lifted, inset darker with a border.

## Typography

Nothing readable is smaller than **14px** in the admin shell (labels, badges, captions, nav, table cells,
chart axes, inputs). Scale: display 40/32 mobile, headline-lg 28, headline-md 20, title 17, body-md 15
(default), body-sm 14, label and mono 14. Use the tokens; never hard-code a smaller `font-size`.
Table headers are 15px bold in `--tb-on-surface` on `--tb-table-header-bg` with a bottom border.

## Inputs and search

A search or text pill draws **one** focus ring, on the pill (`:focus-within`); the native input inside
has no border or outline. `FilterBar`, `WorkspaceSelect` search and `WorkspaceCombobox` already do this.
New pills must copy that pattern (see `.tb-filter-search` in `ui.css`); the global `:focus-visible`
outline would otherwise add a second one.

## Charts

`BarChart` (and `LineChart`, or `type: 'line'` on a series for a combo) always shows concrete values:
y-axis with compact ticks (`formatAxis`) and gridlines, x-axis labels, value labels on bars when they fit,
and a tooltip with exact values (`formatValue`) on hover and keyboard focus (arrow keys move between
categories). Several series add a legend; colours default to `--tb-chart-1..6`. A hidden data table
repeats the numbers for screen readers. Pass money through `formatMoney` and axes through
`formatCompactMoney` so the currency is never assumed.

## Navigation bar

The top pill bar measures its width and keeps the longest prefix of `navigation` plus `promote` items
that fits next to the brand and utilities. If the full pills overflow it drops icons and tightens padding
before moving items into **More** (in priority order, after which `more` items follow). Sidebar and
drawer lists are unchanged: `navigation`, then a second group of `promote` and `more`.

## Components

Import from `components/ui` (`import { Button, Card } from '../../components/ui'`).

| Component | Use it for | Not for |
| --- | --- | --- |
| `AppShell` (+ `AdminShell` in `components/layout`) | The workspace frame: top pill bar or sidebar (user setting), drawer under 1024px, account menu, portal root | Public buyer pages (`PublicLayout`) |
| `DisplayPreferences` | Theme and navigation layout controls (account menu, Settings page) | — |
| `Page`, `PageHeader` | Page width and the title/description/actions row; `variant="entity"` with `media`, `badges`, `meta`, `back` for detail pages | Section titles inside a page (use `Card` titles) |
| `Card` | Any grouped surface with an optional title, description and action; `inset` for nested panels | Full-page backgrounds |
| `KpiCard`, `StatTile` | Headline metrics with change vs. previous period; compact numbers inside cards. `accent` tints the icon chip; unset KPIs cycle through the palette by position | Long lists of numbers (use `DescriptionList`) |
| `Button`, `ButtonLink`, `IconButton` | Actions: one `primary` per area; `danger`/`warning` for disruptive actions; `ButtonLink` for navigation; `IconButton` always has a label | Navigation menus |
| `Badge`, `LifecycleBadge`, `SalesBadge`, `CountBadge` | Status text with a tone; separate lifecycle and sales badges for events; counts on queues and nav | Free-form tags without meaning |
| `SegmentedControl`, `Tabs` | Mutually exclusive filters or periods (`appearance="chips"` for queues with counts); `Tabs` switch panels of one entity | Navigation between pages |
| `FilterBar` | Search plus filters above a list, with removable chips and Clear all | Single search fields in forms |
| `DataTable`, `Pagination` | Tabular records with loading, empty, filtered-empty and error states, row selection, mono/numeric columns, server pagination | Fewer than three fields per row (use `List`) |
| `List`, `ListItem`, `Thumbnail`, `IconTile` | Queue summaries, event rows with images, activity lists | Comparable columns (use `DataTable`) |
| `DescriptionList`, `KeyValueList` | Entity details; label/value summaries such as payments | Editable forms |
| `Timeline` | Chronological history (order events, audit) | Status of a single step (use `Stepper`) |
| `BarChart`, `LineChart`, `MeterBar`, `StackedBar` | Trends and comparisons with axes, values and tooltips; capacity and sell-through | Exact figures without context (pair with numbers) |
| `Field`, `TextInput`, `TextArea`, `WorkspaceSelect` | Form controls with label, hint, error and required state; searchable select for long lists | Native selects with many options |
| `Stepper` | Multi-step flows such as event setup | Tabs |
| `Callout`, `EmptyState` | Inline guidance, warnings, impact previews before a risky action; empty and error panels | Toasts for completed actions (`useToast`) |
| `Menu` | Overflow row actions, More navigation, account menu | Primary actions (use `Button`) |
| `Dialog`, `ConfirmDialog` | Focused tasks and confirmations; destructive confirmations show what will happen | Information that fits the page |
| `CopyableId`, `Mono` | Order refs, transaction and ticket IDs | Ordinary text |
| `TicketPass` | A ticket as a card: event, date, venue, section/row/seat, reference code, status, QR slot, optional full-screen action | Order lists (use `List`) |
| `ResultPanel` | Outcome of a buyer step (payment result, confirmation, not found, empty): tone icon, title, body, key facts, actions | Inline form errors (use `Callout`) |
| `StickyActionBar` | Total and the one primary action of a purchase step; docks on narrow tall viewports, stays in flow on short ones | Pages with several primary actions |
| `OrderSummary` | Order lines, optional subtotal, total and the all-in note. No fee rows: TicketBox charges no fees | Itemised fees (there are none) |
| `PosterFallback` | Event image placeholder with a title-derived tint from tokens | Decorating events that have a poster |
| `AuthCard` | The card around a sign-in, registration or recovery form (used by `AuthLayout`) | Workspace forms (use `Card`) |
| `EventCard`, `HoldTimer`, `PurchaseProgress`, `BuyerState` | Buyer event tile, the one purchase deadline, the four purchase steps, loading/empty/error messages (old import paths re-export) | Workspace lists |

## Rules

- **No hardcoded colours.** Use `--tb-*` tokens. `npm run lint` runs `scripts/check-colors.mjs`: a file
  may not gain colour literals, and new files may have none. When a migration removes literals, run
  `node scripts/check-colors.mjs --update` to lower the baseline.
- **No duplicate components.** Before writing a component, check this list and `/admin/design-system`.
  Extend an existing component with a prop rather than copying it.
- **No new UI libraries.** React, TypeScript, Vite, Tailwind 4 and `lucide-react` icons only.
- **New patterns go into the library first:** add the component to `components/ui` with tests, show it
  on `/admin/design-system`, document it here, then use it on the page.
- **All text goes through i18next** (`ui` namespace for library strings), in English and Vietnamese.
- Keep IDs, codes and references in `Mono`; never use the mono face for prose.

## Workflow for UI work

1. Read this file and open the closest reference in `docs/design/screens/` (mapping in
   `docs/design/README.md`). For a screen without a mockup, use the closest one and compose only from
   existing components.
2. Build with library components and tokens.
3. Screenshot the result (`node scripts/design/screenshot.mjs <route>` against a dev server, or the
   Compose stack for real data) in light and dark, top and sidebar navigation, and compare it with the
   reference. Fix mismatches before review.
4. Run `npm run lint`, `npm test` and `npm run build` in `frontend/`.
