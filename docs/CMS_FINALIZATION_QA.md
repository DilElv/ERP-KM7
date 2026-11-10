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

## Remaining acceptance work (not complete)

- Dedicated favicon ICO/SVG validation and upload; video storage is not configured.
- Global revision/rollback, navigation reordering, and consolidation of legacy
  navigation publishing with the new global editor.
- Import/verification of all existing hardcoded marketing content into drafts.
- Review section title/subtitle/CTA/count controls.
- Remaining dashboard extraction, overview graphs and table standardization.
- Employee notification/history/task work and explicit check-in permission audit.
- Integration tests for actual publish transactions, rollback, CMS RBAC and
  approved-only DB queries; authenticated E2E and clock-in/payment regressions.

## Responsive / browser evidence

Required viewports: 320, 375, 768, 1024, 1440. For every admin tab and employee
workspace record overflow (`scrollWidth > clientWidth`), drawer, keyboard focus,
44px controls, table/card layout, forms and charts. Check public link/image status,
console errors and stylesheet response `200 text/css`.

These visual/authenticated checks are **not yet executed**. Unit tests are not
evidence of browser layout, database isolation or successful production rollout.

## Production gate

No production migration/deployment is recorded by this change. No fresh production
backup or restore drill has been performed in this session. Prior checkpoint in
CMS_ROLLOUT_SAFETY.md must not be treated as a fresh backup.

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
  77 static pages. Two prior attempts were interrupted by harness server restarts.
- Final sequential `npm run typecheck`: passed. An earlier run overlapped Next
  regeneration of `.next/types` and failed with TS6053; that run is superseded.
- Final `npm test`: 19 passed, 0 failed (includes seven new CMS tests).
- Final `npm run lint`: 0 errors, two existing console.log warnings.
- Production read-only smoke script: `/`, `/tentang`, `/fasilitas`, `/lokasi`,
  `/ulasan`, `/jadwal-tarif`, `/login` all HTML 200; each referenced CSS returned
  200 text/css. This verifies the currently deployed version, not these local edits.
- Browser tool connection timed out; no visual screenshot evidence obtained.
- User selected production SSH, but no local SSH config/host/key was available
  during audit. Fresh backup, restore-check and deployment remain blocked on
  connection details and completion of acceptance work.
- No release commit created; changes remain in the working tree based on c68b9d2.
- No Prisma schema changes/migrations added. Global CMS uses existing settings.
