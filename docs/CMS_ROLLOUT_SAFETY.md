# CMS rollout — safety checkpoint

This document records the safety gate completed before the local dashboard/CMS
work. It intentionally contains no database credentials or other secrets.

## Completed checkpoint

- **Backup time:** 2026-11-09 23:36 (VPS server time)
- **Database:** PostgreSQL custom-format dump, stored under
  `/var/backups/km7/db-20261109-233645.dump`.
- **Media:** archive of the current local upload storage, stored under
  `/var/backups/km7/uploads-20261109-233645.tgz`.
- **Off-server copies:** copies of both artifacts were downloaded to the
  approved local OpenCode temporary backup location.

## Restore verification

The database dump was restored to a temporary database named
`km7_restore_check`, without changing `km7_erp`. The restored database
contained 29 public tables. Key row-count checks passed:

| Table | Rows |
| --- | ---: |
| `users` | 18 |
| `bookings` | 2 |
| `transactions` | 10 |
| `expenses` | 1 |
| `employees` | 15 |
| `audit_logs` | 151 |

`km7_restore_check` was dropped immediately after verification. No production
schema, operational data, media, or application build was changed as part of
this checkpoint.

## Required gate before any CMS migration or production deploy

1. Create a fresh database and media backup immediately before the change.
2. Verify the backup can be restored to an isolated database.
3. Apply only additive CMS tables; do not alter booking, payment, finance,
   payroll, attendance, authentication, or existing landing tables.
4. Run typecheck, lint, unit tests, build, and CMS regression checks in local
   or staging.
5. Obtain explicit production approval after a visual review.

## Rollback

- **Code:** revert the release commit and use the existing atomic deployment
  script.
- **Database:** CMS changes must be additive. Existing tables are never
  reverted or reset. If necessary, disable the CMS code path and leave new
  tables intact until a separately approved cleanup.
- **Content/media:** do not delete existing uploaded files during rollback;
  only stop resolving their CMS references.
