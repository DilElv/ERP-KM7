# KM7 finalization — execution ledger

Baseline: `c68b9d2`. Working tree clean at audit start, 10 November 2026.

## Implemented locally

- Visual section/item editing, confirmed deletion, unique-ID duplication, visibility,
  HTML5 ordering with keyboard-operable move buttons; live state preview.
- Zod document, global settings and media metadata validation; safe internal/HTTPS
  URLs; protocol-relative URLs, credentials and control characters rejected.
- Publish is blocked if draft save fails. Page loading cancels stale requests.
- Media multi-upload using existing signature/MIME/5 MB checks; reusable picker,
  metadata editing, search, server pagination, protected reference deletion.
- Global draft/published settings using existing SystemSetting (no schema migration).
- Published SEO for home/about/facilities/location/reviews; published global values
  feed navbar/footer with existing fallbacks.
- Existing reviews repository remains the source of approved reviews.
- Review CMS section (`REVIEWS`) controls eyebrow/title/description/CTA and a
  1–48 display limit. Review cards are still read only from status `APPROVED`
  rows; the section never embeds testimonials in CMS JSON.
- Favicon upload endpoint accepts ICO/PNG/SVG only, validates signatures, caps
  size at 512 KB and rejects SVG script/event/external-embed patterns. Uploaded
  favicons are served publicly only when the published global CMS references
  them.
- Global CMS revisions (last 20) are snapshotted in existing `SystemSetting`.
  Restore writes only the draft, never publishes, and preserves the active draft
  as a revision before restoring.
- Header/footer navigation can be reordered/deleted/added in Global CMS. The
  legacy navigation editor is retained only as a labelled fallback.
- Employee portal now shows 14-day shifts, shift-change notices from the additive
  `Shift.updatedAt` column, 30-day personal attendance history, 15 recent
  account audit entries, today’s booking tasks, and code-based customer check-in.
  Check-in only writes an audit log; it never changes booking/payment state and
  never returns amounts.
- Safe draft seeder (`npm run cms:seed-drafts`) imports existing landing content
  into empty CMS drafts only. It never publishes and never overwrites non-empty
  drafts. Run it after backup, then verify drafts before publishing.

## Remaining acceptance work (updated 2026-11-11)

- Import/verification of all existing hardcoded marketing content into drafts.
  The seeder is available, but its drafts require human visual verification and
  publishing.
- CMS now supports additive `VIDEO` (MP4/WebM, 20 MB video-only policy) and
  `MAP` (Google Maps embed allowlist) sections. Images keep the existing 5 MB
  cap. Video/poster files upload through the existing media library with
  separate signature checks and Range-capable local serving.
- Employee table has explicit permanent delete with a history/admin guard;
  employees with shifts, attendance, or payroll are blocked and must be
  deactivated. Shift cells have per-shift delete with an explicit
  attendance-reference guard and confirmation.
- CMS publish/rollback, CMS RBAC, approved-only review lifecycle, payment guard,
  clock-in/out, and destructive payment mutation (manual booking → DP →
  settlement → reversal) now have opt-in E2E coverage. The payment mutation gate
  runs only in staging and passed 7/7 there on 2026-11-12.
- Employee booking tasks are an explicitly narrow operational permission: they
  expose today/next-7-day customer names, masked phone numbers, field, time and
  payment status only. They do not expose amounts, proof images or finance APIs.
  This decision must remain documented; do not reuse admin booking endpoints.
- Staging is provisioned same-host at `127.0.0.1:3189`; separate hostname/TLS,
  outbound network blocking and offsite encrypted backups remain future work.
- Dashboard extraction is now split into overview, calendar panel, finance panel,
  shared types, labels, table wrapper and trend chart. Cross-tab service/WA state
  stays in the parent page; calendar/finance filters and mutation handlers are
  local to their panels.

## Responsive / browser evidence

Required viewports: 320, 375, 768, 1024, 1440. For every admin tab and employee
workspace record overflow (`scrollWidth > clientWidth`), drawer, keyboard focus,
44px controls, table/card layout, forms and charts. Check public link/image status,
console errors and stylesheet response `200 text/css`.

Public pages were checked at all five widths on 2026-11-10 with zero horizontal
overflow and reviewed screenshots (see the production evidence section). On
2026-11-11 the authenticated admin dashboard and employee portal were checked at
320, 375, 768, 1024 and 1440 px using temporary QA accounts: all ten combinations
had zero horizontal overflow, no page errors and no 5xx responses. The employee
320 px header was fixed (truncating title, icon-only logout below `sm`) after the
first run found a 2 px overflow. Screenshots at 320 and 1440 px were reviewed.

## Production gate

Release `12132b0` was pushed to `origin/feat/full-cms-redesign` and deployed to
production through `scripts/deploy-atomic.sh` on 2026-11-10. No Prisma migration
was required. The previous release checkpoint is superseded by the fresh backup
recorded below.

Before release: typecheck, lint, tests, build; fresh DB/media backup; isolated
restore-check; reviewed additive migrations as km7_app; Prisma generation;
`erp-web/scripts/deploy-atomic.sh`; service health; CSS and authenticated smoke.
Rollback code through atomic deployment of the previous source revision; preserve
CMS/operational tables and media. Never seed/reset production.

## Permission audit findings

- `GET /api/v1/bookings?scope=admin` uses `requireAdminAccess`; it is not an
  employee task API. Customer names/phones must not be exposed by reusing it in
  the employee portal. No existing customer check-in permission was found in
  the inspected auth/bookings routes, so adding that action requires a concrete
  permission decision rather than implicitly widening EMPLOYEE access.
- `/api/v1/hris/me` resolves the employee from the authenticated user's ID and
  currently supplies today's attendance plus seven days of shifts. Historical
  endpoints must preserve this ownership boundary.
- CMS endpoints retain the existing ADMIN/API-key guard. That guard permits
  unauthenticated development access when ADMIN_API_KEY is absent; use configured
  credentials and production-mode guards when testing RBAC.

## Execution evidence

- Final `npm run build`: passed; Next.js compiled, validated types and generated
  81 static pages. Two prior attempts were interrupted by harness server restarts.
- Final sequential `npm run typecheck`: passed. An earlier run overlapped Next
  regeneration of `.next/types` and failed with TS6053; that run is superseded.
- Final `npm test`: 21 passed, 0 failed (includes review-section and favicon tests).
- Final `npm run lint`: 0 errors, two existing console.log warnings.
- Production read-only smoke script: `/`, `/tentang`, `/fasilitas`, `/lokasi`,
  `/ulasan`, `/jadwal-tarif`, `/login` all HTML 200; each referenced CSS returned
  200 text/css. This verifies the currently deployed version, not these local edits.
- Browser tool connection timed out; no visual screenshot evidence obtained.
- User selected production SSH, but no local SSH config/host/key was available
  during audit. Fresh backup, restore-check and deployment remain blocked on
  connection details and completion of acceptance work.
- Release commit `12132b0`; no Prisma schema changes/migrations added. Global CMS
  uses existing settings.

## Production release evidence — 12132b0

- Git: commit `12132b0` pushed to `origin/feat/full-cms-redesign`.
- Fresh backup: `/var/backups/km7/release-12132b0-20261110-145417` (mode 700):
  custom-format DB dump, `uploads.tgz`, source archive, manifests and SHA-256.
- Restore check: isolated temporary database restored with `--exit-on-error`;
  33 public tables. Counts: users 18, bookings 2, employees 15, audit_logs 251,
  cms_pages 5; temporary database dropped after verification.
- Pre-existing data observation: `transactions=0` and `expenses=0` in both the
  fresh backup and live DB, unlike the older 2026-11-09 checkpoint (10 and 1).
  This difference predates this release and was not modified by the deployment.
- Source sync: full release tree copied to `/var/www/km7-erp` while preserving
  server `.env`, `var/uploads`, `tsconfig.json` and backup directories. Post-sync
  comparison: 233 release files, 0 missing, 0 different.
- Deployment: Prisma client generated, atomic build completed (77 pages), service
  `km7-erp` active, `.next-prev` retained for code rollback.
- Production smoke: `/`, `/tentang`, `/fasilitas`, `/lokasi`, `/ulasan`,
  `/jadwal-tarif`, `/login` returned HTML 200 with referenced CSS 200 text/css.
  `/api/v1/cron/health` returned 200 with DB and disk checks OK (58.3% used).
  Admin-key read-only checks returned 200 for global CMS, media, home draft and
  navigation. Live counts after deploy match backup: users 18, bookings 2,
  employees 15, cms_pages 5.
- Not executed: interactive login/dashboard/employee session, CMS publish against
  production data, responsive viewport audit, and authenticated E2E. These remain
  open acceptance items; no production content was published by this release.

## Production release evidence — 32bcedb (CMS + employee workspace)

- Git: commit `32bcedb` pushed to `origin/feat/full-cms-redesign`.
- Fresh backup: `/var/backups/km7/release-employee-cms-20261110-163206`
  (mode 700) with DB dump, uploads archive, pre-release source archive and
  SHA-256 manifest.
- Restore check: isolated temporary DB restored with `--exit-on-error`; 33 public
  tables; users 18, bookings 2, employees 15, cms_pages 5. Temporary DB dropped.
- Migration history: `20261110_add_full_dynamic_cms` was baselined with
  `prisma migrate resolve --applied` because its tables already existed.
  `20261110_add_shift_updated_at` was applied additively as the `postgres` table
  owner (the tables are owned by `postgres`, not `km7_app`), then marked applied.
  Verification: 70/70 `employee_shifts` rows have non-null `updatedAt`;
  `prisma migrate status` reports “Database schema is up to date!”.
- Deployment: atomic build completed with 81 pages; service `km7-erp` active;
  `.next-prev` retained for rollback.
- Public smoke: `/`, `/tentang`, `/fasilitas`, `/lokasi`, `/ulasan`,
  `/jadwal-tarif`, `/login` all HTML 200 with CSS 200 text/css.
- Health: `/api/v1/cron/health` returned 200 with DB OK and disk 58.4% used.
- CMS RBAC/read-only: global, media, pages, home draft, navigation and audit
  returned 200 with admin API key; the same global endpoint returned 401 without
  a key. `/api/v1/hris/me` and `/me/bookings` returned 401 without a session.
- Favicon validation: authenticated invalid PNG returned 400 and was not stored.
- CMS draft seeder: 0 created, 5 filled, 0 skipped; `cms_pages` remain
  `DRAFT`, `published` is null for all five. Draft section order verified:
  home HERO, about TEXT, facilities TEXT, location TEXT, reviews REVIEWS.
  Nothing was auto-published.
- Responsive browser QA: 7 public routes at 320, 375, 768, 1024 and 1440 px
  (35 combinations) all returned HTTP 200 (one cached 304 accepted) with zero
  horizontal overflow. Full-page screenshots after scroll-reveal at 320 and
  1440 px were reviewed for `/`, `/ulasan`, `/jadwal-tarif` and `/login`;
  navigation, forms, rate cards and review states render without clipping.
  One 375 px `/ulasan` load hit a transient navigation timeout and passed on
  immediate retry. Console observed `/favicon.ico` 404 because no favicon is
  configured and global CMS is unpublished; this is cosmetic and the CMS
  favicon upload is the intended remedy.
- Public interaction smoke: at 320 px the mobile menu opened, exposed all
  expected header links and navigated to `/jadwal-tarif`; the empty review form
  was blocked by native validation and sent no `POST /api/v1/reviews`.
- Link/asset check: all unique same-origin URLs discovered on the seven public
  routes returned 2xx; CSS returned `text/css` and image URLs returned image
  content types.
- Not executed in this release: authenticated admin/employee login and
  clock-in/out, CMS publish/rollback against live data, staging, and encrypted
  offsite backup. These remain open.

## Production + staging release evidence — 2026-11-11

### Dashboard, tables and employee layout

- Extracted the overview tab into `dashboard-overview.tsx`; added shared
  `dashboard-labels.ts`, `dashboard-table.tsx` and `revenue-trend-chart.tsx`.
  The trend chart aggregates daily income/expense from the existing separate
  `KAS_LAPANGAN` and `KAS_PARKIR` ledger response; it never merges balances.
- Added a seven-day cash-flow trend to the overview, sourced from
  `/api/v1/analytics/ledgers?start=<H-6>&end=<selected>`.
- Standardized the four large dashboard tables through one scroll/table wrapper.
- Fixed employee portal 320 px header overflow (title truncation and icon-only
  logout under `sm`) found during authenticated QA.

### Automated tests

- `npm run typecheck`: passed.
- `npm run lint`: 0 errors, 2 pre-existing `console.log` warnings.
- `npm test`: 21 passed, 0 failed.
- `npm run build`: passed; 81 pages generated.
- New opt-in suite `npm run test:e2e` (`tests/e2e/production-flows.test.ts`):
  CMS RBAC, payment guard, CMS publish/rollback, approved-only review lifecycle,
  and employee clock-in/out. Mutating tests require `E2E_ALLOW_MUTATIONS=true`.
- E2E against production: 1 read-only public-review test passed (no credentials
  needed) and 4/4 authenticated tests passed earlier with temporary QA accounts.
  The publish test asserted the published document equals the draft and
  `/ulasan` returned 200; rollback restored the draft. Clock-in/out used server
  time from `/api/v1/hris/time` because the QA workstation clock was not
  authoritative.
- E2E against isolated staging: 6/6 passed, including mutations. The review test
  submitted a PENDING review, proved it was absent from the public API, approved
  it, proved it appeared, then deleted it and verified the public list contained
  only APPROVED rows. The test has a `finally` cleanup so a failed assertion
  cannot leave a visible review behind.
- Production cleanup after mutation tests: `reviews` restored to `DRAFT` with
  `published = null` and draft byte-equivalent to the pre-test snapshot; test
  attendance, test CMS revisions, test audit rows and both temporary QA users
  were deleted. Final `cms_pages`: all 5 `DRAFT`, all `published` null.

### Authenticated responsive QA (production)

- Admin dashboard and employee portal at 320, 375, 768, 1024 and 1440 px:
  10/10 combinations zero horizontal overflow, no page errors, no 5xx.
- Confirmed overview trend section visible; reviewed 320/1440 screenshots.
- Temporary QA account credentials were never printed in chat and were removed
  after tests.

### Deployment and smoke

- Atomic deploy via `scripts/deploy-atomic.sh`; service `km7-erp` active;
  `.next-prev` retained.
- Public smoke: `/`, `/tentang`, `/fasilitas`, `/lokasi`, `/ulasan`,
  `/jadwal-tarif`, `/login` all HTML 200 with referenced CSS 200 `text/css`.
- `/api/v1/cron/health`: 200; DB OK, disk 68.1% used.
- Staging: `/var/www/km7-erp-staging`, service `km7-erp-staging`, separate
  `km7_erp_staging` DB/role, `127.0.0.1:3189` only, mock providers, QA accounts
  isolated from production. Details in `docs/STAGING_AND_OFFSITE.md`.
- Offsite encrypted backup was intentionally not configured in this release per
  owner instruction because backups already exist on the server. This is recorded
  as a disaster-recovery gap, not as completed offsite protection.
