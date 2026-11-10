# Runbook Owner — KM7 ERP

Panduan ini untuk pemilik/admin operasional. Jangan pernah menaruh password, token, atau file `.env` di GitHub/chat.

## Checklist harian

1. Buka **Admin → Keuangan**.
   - Pastikan Kas Parkir dan Kas Lapangan sesuai catatan fisik/bank.
   - Periksa transaksi yang belum sinkron ke Sheets dan tombol **Sinkron Sheets** bila sakelar Sheets aktif.
   - Tutup buku untuk masing-masing kas setelah operasional selesai.
2. Periksa **Refund Menunggu Persetujuan** dan **Koreksi Absensi**.
3. Periksa **Audit Log** bila ada koreksi/void/refund yang tidak dikenali.
4. Periksa status WhatsApp gateway bila notifikasi booking tidak terkirim.

## Pembayaran booking

- Pelanggan membuka `/booking/KODE?phone=...`, mengunggah bukti DP minimal Rp300.000, lalu admin memverifikasi dari dashboard.
- DP yang terverifikasi masih berstatus booking `PENDING`; slot tidak dilepas. Booking menjadi `PAID` hanya setelah pelunasan terverifikasi.
- Jangan melakukan void langsung untuk refund biasa. Buat pengajuan refund agar approval dan reversal ledger tercatat.
- Setiap verifikasi DP/pelunasan mencoba sinkronisasi Sheets otomatis. Kegagalan tidak membatalkan pembayaran; retry dijalankan cron.

## HRIS dan payroll

- Isi **upah harian** pada profil karyawan bila payroll ingin dihitung otomatis dari absensi.
- Payroll otomatis hanya membuat data untuk karyawan aktif berupah harian dan memiliki absensi hadir pada periode tersebut.
- Pilih buku kas yang dibebani gaji sebelum menandai payroll `Dibayar`.
- Slip gaji PDF tersedia dari aksi setiap baris payroll.
- Sebelum mengaktifkan geofence, isi koordinat dari lokasi arena menggunakan tombol **Gunakan lokasi saya** di Admin → HRIS. Jangan memasukkan koordinat perkiraan.
- Deteksi wajah browser bersifat best-effort; bukan pengganti verifikasi manual atau layanan anti-spoofing khusus.

## Keamanan akun

1. Ganti password admin default segera setelah instalasi.
2. Aktifkan **2FA** di Admin → Audit Log → Keamanan Sistem.
3. Simpan kode cadangan 2FA offline; kode hanya terlihat sekali.
4. Bila ponsel/laptop hilang, gunakan **Putuskan Sesi**. Opsi semua pengguna memerlukan password dan teks konfirmasi.
5. Audit log dipertahankan 365 hari secara default (`AUDIT_RETENTION_DAYS`). Ekspor CSV sebelum masa retensi jika perlu arsip lebih lama.

## Monitoring dan cron produksi

Endpoint cron memiliki proteksi `CRON_SECRET` (gunakan secret baru, tidak sama dengan password). Tambahkan pada `/var/www/km7-erp/.env`:

```env
CRON_SECRET="<openssl rand -hex 32>"
AUDIT_RETENTION_DAYS="365"
INTEGRATION_LOG_RETENTION_DAYS="90"
# opsional; bila kosong alert dikirim ke admin aktif pertama
ALERT_WA_PHONE="628xxxxxxxxxx"
```

Pasang unit systemd dari repo pada VPS:

```bash
install -m 700 /var/www/km7-erp/scripts/systemd/km7-erp-cron.sh /usr/local/sbin/km7-erp-cron.sh
install -m 644 /var/www/km7-erp/scripts/systemd/*.service /var/www/km7-erp/scripts/systemd/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now km7-erp-sheets.timer km7-erp-health.timer km7-erp-maintenance.timer
systemctl list-timers 'km7-erp-*'
```

- Sheets retry: setiap 5 menit.
- Health check + alert WhatsApp: setiap 15 menit.
- Retensi audit/log serta release hold kedaluwarsa: setiap hari 03:10 WIB.
- Uji manual: `systemctl start km7-erp-health.service` lalu `journalctl -u km7-erp-health.service -n 30`.

## Deploy aman

1. Pastikan `git status`, `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` bersih/lulus di lokal.
2. Upload/pull source pada VPS.
3. Buat backup DB dan `var/uploads` fresh, lalu restore-check dump ke database temporary terisolasi. Periksa pemilik tabel sebelum migrasi: tabel produksi saat ini dimiliki `postgres`, sehingga `prisma migrate deploy` dengan user aplikasi dapat gagal `must be owner of table`.
   ```bash
   cd /var/www/km7-erp
   # Jika seluruh tabel memang dimiliki user DATABASE_URL:
   #   npx prisma migrate deploy
   # Jika tabel dimiliki postgres, terapkan SQL additive sebagai postgres lalu catat:
   #   sudo -u postgres psql -d km7_erp -v ON_ERROR_STOP=1 -f prisma/migrations/<nama>/migration.sql
   #   npx prisma migrate resolve --applied <nama>
   npx prisma generate
   bash scripts/deploy-atomic.sh
   ```
4. Bila migrasi berhenti pada `must be owner`, **jangan** memakai `--force-reset` dan jangan menjalankan seed. Minta DBA/root memeriksa ownership dan SQL aditif berikut, lalu set owner tabel baru ke role aplikasi (`km7_app`):
   ```bash
   npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script
   ```
   Review SQL tersebut terlebih dahulu; hanya `ADD COLUMN`, `CREATE TABLE`, dan indeks yang boleh diterapkan tanpa approval perubahan data.
5. Verifikasi `/api/v1/cron/health` dan login admin/karyawan. Jangan menjalankan `db:seed` di produksi.

## Pemulihan

- Backup PostgreSQL lokal: `/usr/local/sbin/backup-km7-postgres.sh`.
- Restore hanya setelah approval pemilik: `/usr/local/sbin/restore-km7-postgres.sh /var/backups/km7-postgres/<file>.dump`.
- Backup lokal bukan DR. Salin backup terenkripsi ke penyimpanan offsite dan uji restore minimal bulanan.
