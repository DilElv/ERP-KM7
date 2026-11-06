# Operasional & Keamanan KM7

## Login

- **Pelanggan (USER):** gunakan nomor WhatsApp + OTP atau password, lalu diarahkan ke jadwal booking.
- **Karyawan/Admin:** dapat memakai password/OTP yang sudah ada. Google Sign-In hanya tersedia untuk email staf yang telah dibuat di tabel `users` dengan role `EMPLOYEE` atau `ADMIN`.
- Sesi portal berakhir maksimal setelah 12 jam. Login dibatasi per nomor dan IP untuk mengurangi brute-force.

## Mengaktifkan Google Sign-In untuk staf

1. Buka Google Cloud Console, buat project atau gunakan project perusahaan.
2. Configure OAuth consent screen. Pilih **Internal** bila memakai Google Workspace perusahaan.
3. Buat **OAuth Client ID → Web application**.
4. Tambahkan redirect URI:
   `https://kolu.sixstarsacademy.com/api/auth/callback/google`
5. Isi `.env` production:
   ```env
   AUTH_GOOGLE_ID="...apps.googleusercontent.com"
   AUTH_GOOGLE_SECRET="..."
   ```
6. Pastikan email Google staf sama persis dengan kolom `users.email`, akun aktif, dan rolenya `ADMIN` atau `EMPLOYEE`.
7. Restart `km7-erp`, lalu tombol Google akan muncul di halaman login.

Sistem tidak membuat user atau memberikan role otomatis dari akun Google.

## Backup database

VPS menjalankan backup PostgreSQL harian pukul **02:15 WIB**:

- Script: `/usr/local/sbin/backup-km7-postgres.sh`
- Lokasi: `/var/backups/km7-postgres`
- Retensi lokal: 30 hari
- Integritas: setiap file `.dump` punya checksum `.sha256`

Backup lokal belum cukup untuk pemulihan bencana. Salin terenkripsi secara berkala ke penyimpanan offsite yang dikuasai perusahaan (misalnya S3, Backblaze, Google Cloud Storage, atau Drive bisnis), lalu lakukan uji restore minimal setiap bulan.

Contoh restore darurat:

```bash
/usr/local/sbin/restore-km7-postgres.sh /var/backups/km7-postgres/km7_erp_YYYYMMDD_HHMMSS.dump
```

## Foto absensi

- Hanya Admin yang dapat melihat semua foto.
- Karyawan hanya dapat melihat foto absensinya sendiri.
- File lokal tidak lagi dapat diakses publik tanpa sesi login.
- Unggahan diperiksa ukuran, MIME, dan signature berkas.

## Batas saat ini

- Rate limit masih in-memory karena VPS hanya menjalankan satu instance aplikasi. Bila nanti memakai banyak instance, pindahkan ke Redis.
- Disk VPS pernah melewati 90%. Jangan hapus aplikasi di `/opt` atau backup lain tanpa persetujuan pemilik; perlu pembersihan terencana atau upgrade disk.
