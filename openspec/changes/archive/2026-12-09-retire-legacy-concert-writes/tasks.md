# Tasks

## 1. Catalog and gateway

- [x] 1.1 Inventory legacy write endpoints and their callers; record kept endpoints with callers in `design.md`.
- [x] 1.2 Remove legacy write endpoints, unused service code and tests; add removal tests.
- [x] 1.3 Update `infra/nginx/gateway.conf`, `docs/api.md`, Catalog `GLOSSARY.md` if terms go away, `scripts/ci/java-suites.json` if suites change.

## 2. Web

- [x] 2.1 Delete the five legacy admin pages, their folders and API functions; move shared guest-import components to `features/guest-lists`.
- [x] 2.2 Redirect old admin URLs to `/admin/events`; remove legacy links and pickers in admin pages and reports.
- [x] 2.3 Remove unused i18n keys in en and vi.
- [x] 2.4 Update browser fixtures that open legacy admin routes.

## 3. Verification

- [x] 3.1 Catalog Maven verify and boundary gate; web lint, test and build.
