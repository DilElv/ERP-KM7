# Staging and offsite operations

## Staging requirements (not provisioned)

- Separate hostname, service user, build directory, upload root and PostgreSQL DB.
- Separate secrets and NextAuth URL; no production session/cookie sharing.
- Restore a production snapshot only into an isolated sanitization database.
  Replace names, phones, email, addresses and free-text identifiers; remove OTPs,
  sessions, password hashes, recovery codes, selfie/payment images and provider
  credentials. Verify sanitization before allowing staging application access.
- Block outbound payment/WhatsApp/n8n/Sheets production hosts at network level;
  use sandbox keys and mock receivers. Disable scheduled production jobs.
- Run test users only in this isolated DB; never run seed against production.
- Use staging for CMS publish/rollback, media guards, booking/finance and employee
  selfie/geofence/server-time regression before any production release.

## Encrypted offsite backup runbook

Configuration (root-owned env file mode 0600, never commit):

```sh
KM7_DATABASE=km7_erp
KM7_UPLOAD_ROOT=/var/www/km7-erp/var/uploads
KM7_BACKUP_ROOT=/var/backups/km7-offsite
KM7_OFFSITE=private-backup-host:/srv/private/km7
KM7_AGE_RECIPIENT=age1... # public recipient only; private key stored offline
```

1. Set `umask 077`; create timestamped working directory under backup root.
2. `sudo -u postgres pg_dump -Fc --no-owner --no-privileges km7_erp` into a
   protected dump. Use the configured database, not a hardcoded alternative.
3. Snapshot/archive `var/uploads` with `tar -czf uploads.tgz -C "$KM7_UPLOAD_ROOT" .`.
   Coordinate a short upload maintenance window or filesystem snapshot so media
   references and files are consistent. Include private storage-provider exports
   if Cloudinary is configured; a local tar alone is then insufficient.
4. Generate SHA-256 manifest. Restore dump into a uniquely named temporary DB,
   `pg_restore --exit-on-error --no-owner --no-privileges`; compare table counts,
   sample bookings and both cash ledgers. Drop only this temporary DB afterward.
5. Encrypt dump, media and manifest with `age -r "$KM7_AGE_RECIPIENT"`; send only
   encrypted artifacts using authenticated SSH/SFTP or private object storage.
   Verify remote checksum and access restrictions. Never use a public bucket/link.
6. Retain 7 daily, 4 weekly, 12 monthly generations remotely. Keep local backups
   for 30 days only after remote verification; do not prune the last verified set.
7. Monthly restore drill: decrypt offsite copies in a private isolated environment,
   restore DB/media, verify hashes, record restore duration/RPO and operational row
   counts, test login/booking/cash separation without production integrations.
8. Record timestamp, commit, artifact hashes, operator, restore result and remote
   verification. Keep private decryption keys outside the production server.

An offsite destination, encryption recipient and successful restore evidence have
not been configured or verified by this runbook.
