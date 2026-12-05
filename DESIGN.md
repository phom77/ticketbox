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
4. **Calm surfaces, strong signals.** Neutral tonal surfaces with no heavy borders; colour is reserved for
   status, primary actions and data.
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
| Accents | `--tb-secondary*` (olive), `--tb-tertiary*` (coral) | Supporting data and highlights |
| Status | `--tb-success*`, `--tb-warning*`, `--tb-error*`; `--tb-tone-{success,warning,danger,info,neutral}-{bg,fg}` | Badges, callouts, validation |
| Surfaces | `--tb-surface` (page), `--tb-surface-container-{lowest,low,,high}`, `--tb-inverse-surface` | Cards are `lowest`; insets step up |
| Text and lines | `--tb-on-surface`, `--tb-on-surface-variant`, `--tb-outline`, `--tb-outline-variant` | Body, secondary text, dividers |
| Derived | `--tb-fill-{faint,subtle,muted,strong}`, `--tb-hover-bg`, `--tb-selected-bg`, `--tb-focus-ring`, `--tb-header-bg` | Interaction states; follow the theme automatically |
| Charts | `--tb-chart-{primary,olive,olive-soft,coral,coral-soft,amber,track}` | Series colours, in this order |
| Type | `--tb-font-{display,body,mono}`; `--tb-text-{display-lg,headline-lg,headline-md,title-md,body-md,body-sm,label-lg,label-md,label-sm,mono-sm}` (+ `--line-height`, `--letter-spacing`, `--font-weight`) | Mulish headings, Radio Canada body, Spline Sans Mono for IDs and codes only |
| Shape | `--tb-radius-{sm,,md,lg,xl,full}` (6/8/12/16/20/pill) | Controls 8, cards 16, pills full |
| Elevation | `--tb-shadow-{card,panel,popover,primary}` | Cards, menus, dialogs, primary button |
| Space | `--tb-gutter-{xs,sm,md,lg,xl}` (4/8/16/20/24), `--tb-section`, `--tb-page-margin`, `--tb-page-narrow` (full-width pages are not capped), `--tb-control-height` | Layout rhythm |
| Motion | `--tb-duration-{state,enter,exit}`, `--tb-ease-*` | Transitions; respect `prefers-reduced-motion` |

Legacy pages rendered inside the new shell pick up the palette through a bridge in `tokens.css`
(`.tb-shell { --ink: …; --coral: … }`). That bridge is temporary and is removed after migration.

## Components

Import from `components/ui` (`import { Button, Card } from '../../components/ui'`).

| Component | Use it for | Not for |
| --- | --- | --- |
| `AppShell` (+ `AdminShell` in `components/layout`) | The workspace frame: top pill bar or sidebar (user setting), drawer under 1024px, account menu, portal root | Public buyer pages (`PublicLayout`) |
| `DisplayPreferences` | Theme and navigation layout controls (account menu, Settings page) | — |
| `Page`, `PageHeader` | Page width and the title/description/actions row; `variant="entity"` with `media`, `badges`, `meta`, `back` for detail pages | Section titles inside a page (use `Card` titles) |
| `Card` | Any grouped surface with an optional title, description and action; `inset` for nested panels | Full-page backgrounds |
| `KpiCard`, `StatTile` | Headline metrics with change vs. previous period; compact numbers inside cards | Long lists of numbers (use `DescriptionList`) |
| `Button`, `ButtonLink`, `IconButton` | Actions: one `primary` per area; `danger`/`warning` for disruptive actions; `ButtonLink` for navigation; `IconButton` always has a label | Navigation menus |
| `Badge`, `LifecycleBadge`, `SalesBadge`, `CountBadge` | Status text with a tone; separate lifecycle and sales badges for events; counts on queues and nav | Free-form tags without meaning |
| `SegmentedControl`, `Tabs` | Mutually exclusive filters or periods (`appearance="chips"` for queues with counts); `Tabs` switch panels of one entity | Navigation between pages |
| `FilterBar` | Search plus filters above a list, with removable chips and Clear all | Single search fields in forms |
| `DataTable`, `Pagination` | Tabular records with loading, empty, filtered-empty and error states, row selection, mono/numeric columns, server pagination | Fewer than three fields per row (use `List`) |
| `List`, `ListItem`, `Thumbnail`, `IconTile` | Queue summaries, event rows with images, activity lists | Comparable columns (use `DataTable`) |
| `DescriptionList`, `KeyValueList` | Entity details; label/value summaries such as payments | Editable forms |
| `Timeline` | Chronological history (order events, audit) | Status of a single step (use `Stepper`) |
| `BarChart`, `MeterBar`, `StackedBar` | Trends and comparisons; capacity and sell-through | Exact figures (pair with numbers) |
| `Field`, `TextInput`, `TextArea`, `WorkspaceSelect` | Form controls with label, hint, error and required state; searchable select for long lists | Native selects with many options |
| `Stepper` | Multi-step flows such as event setup | Tabs |
| `Callout`, `EmptyState` | Inline guidance, warnings, impact previews before a risky action; empty and error panels | Toasts for completed actions (`useToast`) |
| `Menu` | Overflow row actions, More navigation, account menu | Primary actions (use `Button`) |
| `Dialog`, `ConfirmDialog` | Focused tasks and confirmations; destructive confirmations show what will happen | Information that fits the page |
| `CopyableId`, `Mono` | Order refs, transaction and ticket IDs | Ordinary text |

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
