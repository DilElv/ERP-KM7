# Staging and offsite operations

## Staging terisolasi (provisioned 2026-11-11, same-host)

Staging berjalan di VPS yang sama tetapi pada instalasi, database, role, secret,
dan port terpisah. Server hanya listen di `127.0.0.1:3189` sehingga tidak
terekspos publik; akses QA memakai SSH tunnel.

- Aplikasi: `/var/www/km7-erp-staging`, service `km7-erp-staging`, port `3189`.
- Database/role: `km7_erp_staging` / `km7_staging`; password di file root mode 0600.
- Secret: `AUTH_SECRET`, `ADMIN_API_KEY`, `CRON_SECRET` terpisah; provider
  Xendit/WhatsApp/n8n/AI dikosongkan agar jatuh ke mode mock.
- Build memakai salinan `.next` produksi saat provisioning. Setelah perubahan
  kode, jalankan ulang build staging di direktori staging, jangan mengarahkan
  perintah produksi ke database staging.
- Data staging berasal dari `prisma db push` + seed mock, bukan snapshot data
  pelanggan produksi. Akun QA staging hanya hidup di DB staging.
- Jalankan E2E penuh (mutasi publish/rollback, clock-in/out) hanya di staging:

  ```sh
  ssh -N -L 3189:127.0.0.1:3189 root@203.194.115.231
  E2E_BASE_URL=http://127.0.0.1:3189 \
  E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... \
  E2E_EMPLOYEE_EMAIL=... E2E_EMPLOYEE_PASSWORD=... \
  E2E_ALLOW_MUTATIONS=true E2E_ALLOW_PAYMENT_MUTATIONS=true npm run test:e2e
  ```

  Uji pembayaran membuat booking manual, memverifikasi DP, melunasi, lalu
  melakukan reversal pelunasan. Setelah suite, hapus booking/user QA, transaksi,
  absensi, review, revisi CMS, dan audit log dari DB staging. Jangan menjalankan
  gerbang pembayaran ini terhadap produksi.

- Keterbatasan: belum ada hostname/DNS/TLS terpisah, belum ada network block
  outbound, dan belum ada build/worker user terpisah. Jangan pakai staging untuk
  data nyata atau mengarahkannya ke kredensial produksi.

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
not been configured or verified by this runbook. Owner memutuskan backup offsite
tidak dijalankan pada rilis ini karena backup database dan media sudah tersedia
di server; keputusan ini tidak menghapus kebutuhan uji restore berkala dan salinan
terenkripsi di luar server untuk disaster recovery.
