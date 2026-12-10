# Frontend maintenance

- Read `../DESIGN.md` before UI work. Workspace screens (Admin, then Organizer and Staff) use the
  `src/components/ui` library and `--tb-*` tokens. Audience (buyer) pages are a separate design system
  (`--aud-*` tokens, `src/components/audience`), described in `DESIGN_SYSTEM.md`.
- Use the [frontend engineering guides](../docs/engineering/frontend.md) for
  route and component ownership, state and data, accessibility, security,
  performance, and verification.
- Preserve the existing React, TypeScript, Vite and Tailwind setup.
- Use the `--tb-*` tokens from `src/app/tokens.css` for workspace pages and the `--aud-*` tokens from
  `src/app/audience.css` for Audience pages; never mix them. Do not hardcode
  colours (`npm run lint` checks this).
- Reuse layouts, feedback components and API clients before adding alternatives.
- Preserve keyboard access, visible focus, semantic labels and loading/error/empty states.
- Keep role and ownership restrictions consistent with the backend.
- Run `npm run lint`, `npm test` and `npm run build` after frontend changes.
- Check desktop, tablet and mobile layouts when changing visible UI.
