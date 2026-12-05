---
name: "TicketBox Admin Design System"
description: "Clean, high-clarity light-mode operational design system for the TicketBox Admin Workspace, featuring crisp white elevated cards on a soft neutral canvas, deep slate-indigo primary actions, and olive-sage and coral data accents."
---

## Overview

The TicketBox Admin Workspace is a high-clarity, light-mode operational portal built for platform administrators managing large-scale concerts, live-event ticket sales, payment reconciliation, and organizer moderation. The aesthetic balances **Corporate / Modern** precision with **Minimalist** breathing room: pure white cards sit on a cool off-white canvas, separated by hairline borders and soft diffused elevation rather than heavy chrome.

- **Brand Personality:** Calm, authoritative, data-literate, and decisive.
- **Target Audience:** Platform operations leads, finance/reconciliation specialists, trust & safety moderators, and live-event support engineers.
- **Design Style:** Crisp light-mode operational UI with deep slate-indigo active states (`#48496B`), olive-sage (`#94B053`) positive performance indicators, and warm coral (`#E95D2C`) attention/volume accents.

## Colors

The palette pairs a deep slate-indigo primary (`#48496B`) for active navigation pills, primary CTAs, and focus states with crisp neutral surfaces (`#F7F8FA` canvas, `#FFFFFF` cards). Data visualization and status indicators use olive-sage for healthy revenue/sell-through, warm coral for high-demand/heatmaps, amber for pending queues, and crimson for errors or failed payments.

```yaml
colors:
  chart-olive: "#94B053"
  chart-olive-soft: "#CDEB87"
  chart-coral: "#E95D2C"
  chart-coral-soft: "#FFDBD0"
  chart-amber: "#F2B84B"
  success: "#4E660F"
  on-success: "#FFFFFF"
  success-container: "#EAF3D6"
  on-success-container: "#263500"
  warning: "#9A5B00"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#5C3400"
  light:
    primary: "#48496B"
    on-primary: "#FFFFFF"
    primary-container: "#E8E8F4"
    on-primary-container: "#2C2D4E"
    secondary: "#4E660F"
    on-secondary: "#FFFFFF"
    secondary-container: "#EAF3D6"
    on-secondary-container: "#263500"
    tertiary: "#B83B14"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFEDE8"
    on-tertiary-container: "#5D1800"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#690005"
    background: "#F3F4F6"
    on-background: "#111827"
    surface: "#F3F4F6"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F3F6"
    surface-container: "#EAECEF"
    surface-container-high: "#E2E5EA"
    on-surface: "#111827"
    on-surface-variant: "#475569"
    outline: "#94A3B8"
    outline-variant: "#EBEDF2"
    inverse-surface: "#1E293B"
    inverse-on-surface: "#F8FAFC"
  dark:
    primary: "#C3C3EC"
    on-primary: "#2C2D4E"
    primary-container: "#48496B"
    on-primary-container: "#E8E8F4"
    secondary: "#B4D170"
    on-secondary: "#263500"
    secondary-container: "#394D00"
    on-secondary-container: "#D0EE89"
    tertiary: "#FFB59E"
    on-tertiary: "#5D1800"
    tertiary-container: "#842500"
    on-tertiary-container: "#FFDBD0"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0F172A"
    on-background: "#F1F5F9"
    surface: "#0F172A"
    surface-container-lowest: "#1E293B"
    surface-container-low: "#1E293B"
    surface-container: "#283548"
    surface-container-high: "#334155"
    on-surface: "#F1F5F9"
    on-surface-variant: "#94A3B8"
    outline: "#64748B"
    outline-variant: "#334155"
    inverse-surface: "#F1F5F9"
    inverse-on-surface: "#0F172A"
```

## Typography

**Mulish** provides clean geometric clarity for page titles, KPI figures, and card headings. **Radio Canada Big** handles body copy, table cells, navigation items, and form controls with crisp legibility at compact operational sizes. **Spline Sans Mono** is reserved for order references, transaction IDs, timestamps, and reconciliation codes. All numeric metrics, currency amounts, and table figures use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Mulish"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Mulish"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Mulish"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Mulish"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.15px
  title-md:
    fontFamily: "Mulish"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Radio Canada Big"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Radio Canada Big"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Radio Canada Big"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Radio Canada Big"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Radio Canada Big"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The desktop Admin Workspace uses a persistent left sidebar (`248px` wide) paired with a fluid main content area (`max-w-[1440px]`) on a 12-column CSS grid with `20px` (`gutter-lg`) gaps and `24px` (`page-margin`) outer padding. On tablet and mobile viewports, the sidebar collapses into a slide-over drawer and multi-column grids stack cleanly to single or 2-column tracks.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 20px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on tonal contrast (`#F7F8FA` canvas vs. `#FFFFFF` card surfaces) combined with crisp `1px` hairline borders (`outline-variant`) and subtle, ultra-diffused ambient shadows (`0 2px 8px rgba(15, 23, 42, 0.03)`). Avoid heavy drop shadows or glassmorphism blurs.

## Shapes

Generous, friendly corner radii soften data-dense operational views: `16px` (`rounded-xl`) on outer cards and modals, `12px` (`rounded-lg`) on inner sub-cards, table wrappers, and thumbnails, `8px` (`rounded-DEFAULT`) on inputs and compact buttons, and `9999px` (`rounded-full`) on active navigation pills, period switchers, and status badges.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and immediate, keeping administrators in flow without decorative distraction.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, factual, and operational. Use clear action verbs ("Approve release", "Pause sales", "Retry failed") and avoid marketing fluff.
- **Capitalisation:** Sentence case for headings, labels, navigation items, and buttons (`Review queue`, `Needs action`, `Export CSV`).
- **Numbers & Dates:** Format currency with `tabular-nums` (e.g., `$148,920.00` or `₫1.42B`), percentages with explicit `+`/`-` signs (`+12.4%`), and timestamps in concise `MMM D, HH:mm` format.
- **Empty & Clear States:** When an operational queue is empty, state it plainly in one line (e.g., "All operational queues are clear. No pending reviews, support cases, or refunds require action.").

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
