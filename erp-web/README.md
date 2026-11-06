# KM7 Minisoccer — ERP & Management System

Sistem manajemen minisoccer + booking engine untuk **KM7 Minisoccer Serpong**
(PT Manasya Anugerah Sejahtera). Dibangun dengan Next.js 15 (App Router), React 19,
dan PostgreSQL via Prisma.

> ✅ **Status: data runtime sudah di PostgreSQL.** Jadwal lapangan, pendapatan
> eksternal, rekap transaksi, dan HRIS (karyawan/shift/absensi) dibaca/ditulis
> lewat Prisma (`src/lib/repo/*`), lengkap dengan **export CSV / Excel / PDF**.
> Yang masih disimulasikan: invoice Xendit dan pengiriman WhatsApp. Lihat
> [Mock vs Produksi](#mock-vs-produksi).

---

## Fitur

- **Booking Engine** — reservasi 2 lapangan **per jam**, proteksi anti double-booking
  (mutex lock), link checkout Xendit (mock).
- **KM7 Rate Card** — mesin harga tunggal di `src/modules/pricing/pricing.ts`
  (Regular Day / Prime Time / Late Night × Senin / Selasa–Jumat / Weekend & Libur).
  Harga resmi **per 2 jam**; booking per jam dihitung **pro-rata (÷2)**.
  Jam operasional **06:00–24:00**.
- **Kalender slot** — pewarnaan otomatis: Putih (kosong) / Hitam (tutup) /
  Biru (terisi jam ganjil) / Merah (terisi jam genap), blokir manual oleh admin.
- **WhatsApp AI Agent** — chat otomatis via Vercel AI SDK + Gemini
  (cek slot, booking, lapor setoran parkir staf).
- **Mini-HRIS** — CRUD karyawan, jadwal shift, dan presensi clock-in/clock-out
  berbasis foto selfie dengan verifikasi anti-backdating (tersimpan di PostgreSQL).
- **Keuangan & Analitik** — rekap omzet gabungan (booking lapangan + parkir),
  ekspor **CSV / Excel / PDF** (laporan keuangan & rekap absensi),
  sinkronisasi **n8n → Google Sheets** dengan *retry* + riwayat sinkronisasi.
- **Login OTP WhatsApp + RBAC** — masuk tanpa password; role `ADMIN` (dashboard) &
  `EMPLOYEE` (portal karyawan), dijaga middleware.

## Struktur Folder

```
src/
  app/                     → Next.js App Router
    (public)/              → Company profile (route group, URL tidak berubah)
      page.tsx             → Beranda (hero + kartu navigasi)
      tentang/             → /tentang      → profil & standar arena
      fasilitas/           → /fasilitas    → spesifikasi lapangan & fasilitas
      jadwal-tarif/        → /jadwal-tarif → Rate Card + form booking
      ulasan/              → /ulasan       → rating & testimoni komunitas
      lokasi/              → /lokasi       → peta, alamat, kontak
      layout.tsx           → Navbar + Footer bersama
    login/                 → Halaman login OTP WhatsApp
    admin/dashboard/       → Dashboard admin (kalender, keuangan, HRIS, WA sim)
    employee/portal/       → Portal karyawan (absensi selfie)
    not-found.tsx          → Halaman 404
    error.tsx              → Error boundary halaman
    api/
      auth/...             → Endpoint NextAuth + minta OTP
      v1/...               → REST API
      webhooks/...         → Webhook WhatsApp & Xendit
  auth.ts                  → Konfigurasi NextAuth (OTP WhatsApp)
  auth.config.ts           → Bagian NextAuth yang aman untuk Edge/middleware
  middleware.ts            → Guard RBAC untuk /admin & /employee
  lib/
    types.ts               → Tipe domain bersama (satu sumber)
    mock-data.ts           → Data referensi & sumber seed (lapangan, libur, jam)
    validation/            → Validasi input bersama (server + klien)
    phone.ts               → Normalisasi & validasi nomor HP Indonesia
    csv.ts                 → Util CSV murni (aman dipakai di client)
    date.ts                → Util tanggal/zona waktu WIB
    export/                → Pembuat berkas Excel (.xlsx) & PDF (server-only)
    storage/               → Penyimpanan unggahan (lokal / Cloudinary)
    prisma.ts              → Prisma Client singleton (akses database)
    repo/                  → Lapisan data di atas Prisma (schedule, finance, hris)
    otp.ts                 → Layanan OTP WhatsApp (hash, rate limit, verifikasi)
    auth.ts                → Guard endpoint admin (sesi / API key)
  modules/
    booking/               → Service booking + slot mutex
    calendar/              → Logika pewarnaan slot
    hr/                    → Service absensi
    analytics/             → Agregasi keuangan
    automation/            → Webhook n8n / Google Sheets
    payment/               → Adapter Xendit
    pricing/               → Mesin harga KM7 Rate Card (sumber tunggal tarif)
    wa/                    → Adapter pengirim WhatsApp (console/Baileys/Cloud API)
    wa-agent/              → AI agent WhatsApp (prompt + tools)
  components/landing/      → Komponen company profile (Navbar, Hero, PageHeader, dst)
  components/landing/home/ → Section beranda (Fasilitas, Layanan, Cara Booking, Galeri, dst)

prisma/
  schema.prisma            → Skema database PostgreSQL
  seed.ts                  → Seed data (pricing_rules, holidays, fields, users, dll)
../docs/PRD_KM7_v1.1.md       → PRD terbaru (hasil koreksi atas v1.0.0)
../docs/ERD.md                → ERD aktual (semua tabel + catatan selisih PRD)
../docs/FLOW_SISTEM.md        → Alur sistem & checklist uji manual
../docs/n8n-google-sheets.md  → Panduan menghubungkan n8n ke Google Sheets
design/                    → Referensi desain statis (landing mockup)
public/fonts/              → Material Symbols Outlined (self-host, tidak butuh Google Fonts)
../wa-gateway/             → Gateway WhatsApp Baileys (proses Node terpisah)
var/uploads/               → Hasil unggahan foto selfie (tidak di-commit)
```

## Menjalankan

```bash
npm install
npm run dev:fast     # http://localhost:3000 — pakai Turbopack (disarankan)
```

Script lain:

| Script              | Kegunaan                              |
| ------------------- | ------------------------------------- |
| `npm run dev:fast`  | Dev server dengan **Turbopack** (disarankan, 3-20× lebih cepat) |
| `npm run dev`       | Dev server dengan webpack (lama, lambat di mesin ini) |
| `npm run build`     | Build produksi Next.js                |
| `npm run build:fast` | Build dengan Turbopack (**eksperimental**, belum teruji penuh di sini) |
| `npm run start`     | Menjalankan hasil build               |
| `npm run typecheck` | Cek tipe TypeScript (`tsc --noEmit`)  |
| `npm run check:booking` | Uji cepat aturan tanggal WIB & validasi booking (37 kasus) |
| `npm run lint`      | Lint                                  |
| `npm run db:generate` | Generate Prisma Client              |
| `npm run db:push`   | Push skema ke PostgreSQL              |
| `npm run db:seed`   | Isi data awal (pricing, libur, staf)  |
| `npm run db:reset`  | Reset DB + seed ulang (menghapus data)|
| `npm run db:studio` | Buka Prisma Studio                    |
| `npm run wa:install` | Install dependency gateway WhatsApp   |
| `npm run wa:gateway` | Jalankan gateway WhatsApp (Baileys)   |
| `npm run wa:logout` | Hapus sesi WA (scan QR ulang)         |

## Database (sudah dikonfigurasi)

PostgreSQL lokal sudah terpasang & terisi di mesin ini:

- **Database:** `km7_erp`
- **Role:** `km7_admin` (password dev default: `km7_dev_password`)
- **Koneksi:** lihat `.env` → `DATABASE_URL`

```bash
npm run db:push     # sinkronkan prisma/schema.prisma ke database
npm run db:seed     # isi pricing_rules, holidays, fields, users, karyawan, jadwal
npm run db:studio   # buka GUI Prisma Studio
npm run db:reset    # reset total + seed ulang (menghapus seluruh data)
```

> **Aplikasi sekarang membaca/menulis data lewat Prisma.** Jadwal slot, pendapatan
> eksternal, rekap transaksi, serta data HRIS (karyawan, shift, absensi) tersimpan
> di PostgreSQL. Lihat bagian yang masih disimulasikan di
> [Mock vs Produksi](#mock-vs-produksi).

## API Endpoint

Semua route ada di `src/app/api/`.

| Method | Path                                  | Keterangan                                | Auth      |
| ------ | ------------------------------------- | ----------------------------------------- | --------- |
| GET    | `/api/v1/bookings?field=A&date=`      | Ketersediaan slot                          | Publik    |
| GET    | `/api/v1/bookings?scope=admin&date=`  | Daftar booking + data pelanggan            | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/auth/otp`                       | Minta kode OTP WhatsApp                    | Publik    |
| *      | `/api/auth/[...nextauth]`             | Sesi NextAuth (signin/callback/session)    | —         |
| POST   | `/api/v1/bookings`                    | Buat booking + hold slot + invoice        | Publik (idempoten) |
| POST   | `/api/v1/bookings/:code/cancel`       | Batalkan booking + refund ke ledger        | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/bookings/:code/reschedule`   | Pindahkan jadwal (total harus sama)        | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/calendar?date=`              | Kalender slot 2 lapangan (warna)          | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/calendar`                    | Blokir / buka slot (maintenance)          | `ADMIN_API_KEY` |
| GET    | `/api/v1/analytics/summary?date=`     | Rekap harian (atau `start`/`end` + `period`) | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/analytics/transactions?date=`| Ledger harian (pemasukan + pengeluaran)   | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/analytics/expenses?date=`    | Daftar pengeluaran (`start`/`end` opsional)| Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/analytics/expenses`          | Catat pengeluaran operasional             | Sesi admin / `ADMIN_API_KEY` |
| DELETE | `/api/v1/analytics/expenses?id=`      | Hapus pengeluaran (koreksi)               | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/analytics/external-revenue`  | Catat pendapatan parkir/lainnya          | `ADMIN_API_KEY` |
| GET    | `/api/v1/analytics/sync`              | Jumlah ledger yang menunggu sinkron Sheets | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/analytics/sync`              | Dorong ledger + pengeluaran ke Google Sheets | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/pricing`                     | Rate card resmi + hari libur             | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/holidays`                    | Daftar hari libur                        | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/holidays`                    | Tambah/ubah hari libur                   | Sesi admin / `ADMIN_API_KEY` |
| DELETE | `/api/v1/holidays?id=`                | Hapus hari libur                         | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/analytics/export?start=&end=&format=`| Unduh laporan (`csv`/`xlsx`/`pdf`) | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/hris/employees?date=`        | Daftar staf & shift                       | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/hris/employees`              | Tambah karyawan                           | Sesi admin / `ADMIN_API_KEY` |
| PATCH  | `/api/v1/hris/employees/:id`          | Ubah data karyawan                        | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/hris/shifts?employeeId=&from=&days=` | Jadwal shift karyawan             | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/hris/shifts`                 | Atur/ubah shift (`employeeId`, `date`, `startTime`, `endTime`) | Sesi admin / `ADMIN_API_KEY` |
| DELETE | `/api/v1/hris/shifts?employeeId=&date=` | Hapus shift (ditolak bila sudah ada absensi) | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/hris/me`                     | Profil karyawan + absensi hari ini        | Sesi login |
| GET    | `/api/v1/hris/attendance?date=`       | Log kehadiran harian                      | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/hris/attendance/export?date=&format=`| Unduh rekap absensi (`xlsx`/`pdf`)  | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/wa/status`                   | Status pengirim WhatsApp (console/baileys/cloud) | Publik |
| GET    | `/api/v1/automation/logs?limit=`      | Riwayat sinkronisasi n8n + antrean Sheets | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/automation/test`             | Uji kirim event contoh ke n8n             | Sesi admin / `ADMIN_API_KEY` |
| POST   | `/api/v1/uploads`                     | Unggah gambar selfie/bukti (multipart `file`, `folder`) | Sesi login |
| GET    | `/api/v1/uploads/[...path]`           | Menyajikan berkas unggahan (provider lokal)| Publik    |
| POST   | `/api/v1/hris/clock-in`               | Absensi masuk (selfie + anti-backdating)  | Sesi karyawan (atau `ADMIN_API_KEY` + `employeeId`) |
| POST   | `/api/v1/hris/clock-out`              | Absensi keluar                            | Sesi karyawan (atau `ADMIN_API_KEY` + `employeeId`) |
| GET    | `/api/webhooks/whatsapp`              | Verifikasi webhook Meta WhatsApp          | —         |
| POST   | `/api/webhooks/whatsapp`              | Terima pesan WhatsApp → AI agent          | —         |
| POST   | `/api/webhooks/xendit`                | Callback pembayaran → status PAID + ledger | Callback token |
| GET    | `/api/v1/reviews`                     | Ulasan APPROVED + statistik nyata         | Publik    |
| POST   | `/api/v1/reviews`                     | Kirim ulasan (masuk antrean PENDING)      | Publik    |
| GET    | `/api/v1/reviews?scope=admin&status=` | Antrean verifikasi ulasan                 | Sesi admin / `ADMIN_API_KEY` |
| PATCH  | `/api/v1/reviews/:id`                 | Setujui / tolak / tunda ulasan            | Sesi admin / `ADMIN_API_KEY` |
| DELETE | `/api/v1/reviews/:id`                 | Hapus ulasan                              | Sesi admin / `ADMIN_API_KEY` |
| GET    | `/api/v1/audit?limit=&action=`        | Audit log aksi admin                      | Sesi admin / `ADMIN_API_KEY` |

## Dokumentasi Alur & ERD

- [`../docs/ERD.md`](../docs/ERD.md) — ERD aktual (semua tabel, relasi, enum, dan
  selisih terhadap PRD §6).
- [`../docs/FLOW_SISTEM.md`](../docs/FLOW_SISTEM.md) — alur booking/pembayaran,
  keuangan, HRIS, WhatsApp, ulasan, audit + **checklist uji manual** dan
  daftar keterbatasan.

## Login & Role (OTP WhatsApp)

Login memakai **OTP WhatsApp** (tanpa password) lewat NextAuth (Auth.js v5).

1. Buka `/login`, masukkan nomor WhatsApp (contoh admin: `6280000000001`).
2. Mode dev (`WA_PROVIDER=console`): kode OTP **ditampilkan di layar** dan
   juga di-log ke konsol server.
3. Masukkan 6 digit → otomatis diarahkan sesuai role:
   - `ADMIN` → `/admin/dashboard`
   - `EMPLOYEE` → `/employee/portal`

Halaman `/admin/*` dan `/employee/*` dilindungi `src/middleware.ts` (RBAC).

### Pengirim WhatsApp

| `WA_PROVIDER`         | Keterangan                                                                 |
| --------------------- | -------------------------------------------------------------------------- |
| `console` (default)   | OTP hanya di-log ke konsol server. Tanpa kredensial.                       |
| `baileys`             | **Gratis**, lewat gateway Baileys lokal (`WA_BAILEYS_URL`). Tidak resmi.   |
| `cloud-api`           | Resmi Meta (`WA_PHONE_NUMBER_ID` + `WA_ACCESS_TOKEN`).                     |

#### Mengaktifkan mode Baileys (gratis, nomor WA biasa)

```bash
npm run wa:install    # install dependency gateway (sekali saja)
npm run wa:gateway    # jalankan gateway → muncul QR code
```

Scan QR itu di HP: **WhatsApp → Setelan → Perangkat Tertaut → Tautkan Perangkat**.
Setelah terminal menampilkan `Terhubung ke WhatsApp sebagai ...`, ubah `.env`:

```env
WA_PROVIDER="baileys"
WA_BAILEYS_URL="http://localhost:8787"
WA_BAILEYS_TOKEN="km7-dev-gateway-token"
```

lalu restart `npm run dev`. OTP login sekarang terkirim ke WhatsApp sungguhan.

> ⚠️ Baileys tidak resmi — pakai **nomor cadangan**, risiko diblokir Meta.
> Detail lengkap: [`../wa-gateway/README.md`](../wa-gateway/README.md)

#### Nomor yang boleh mencatat pendapatan parkir

Agen WhatsApp hanya menerima setoran parkir dari nomor terdaftar:

```env
# Dipisah koma; format 08xx / 62xx sama-sama diterima.
WA_FINANCE_PHONES="6281234567890,6289876543210"
```

Selain itu, nomor staf seed di `REGISTERED_STAFF_PHONES` juga otomatis diizinkan.
Nomor pengirim diambil dari sesi WhatsApp — bukan dari teks pesan — sehingga
tidak bisa dipalsukan lewat prompt.

### Sinkronisasi Google Sheets

| Variabel | Keterangan |
| -------- | ---------- |
| `N8N_WEBHOOK_BOOKING_PAID` | Webhook saat booking lunas (dikirim langsung). |
| `N8N_WEBHOOK_EXTERNAL_REVENUE` | Webhook saat pendapatan parkir dicatat. |
| `N8N_WEBHOOK_SHEETS` | Endpoint batch untuk tombol **Sinkron Sheets** di dashboard; menerima `{ event: "SHEETS_SYNC", rows: [...] }`. Baris baru ditandai tersinkron setelah n8n membalas 2xx, jadi retry aman. |

Bila URL kosong, aplikasi berjalan di **mode mock**: data tetap tersimpan di
PostgreSQL dan antrean sinkronisasi terlihat di dashboard.

### Penyimpanan foto absensi

| `STORAGE_PROVIDER`    | Keterangan                                                                 |
| --------------------- | -------------------------------------------------------------------------- |
| `local` (default)     | Disimpan di `var/uploads/selfies/` & `var/uploads/expenses/`, disajikan lewat `/api/v1/uploads/...`. |
| `cloudinary`          | Perlu `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Cocok untuk hosting tanpa disk permanen (Vercel). |

Batas unggahan: **maks 5 MB**, format **JPG / PNG / WEBP**. Wajib login.

### Autentikasi endpoint admin

Set `ADMIN_API_KEY` di `.env`. Kirim lewat header:

```
x-api-key: <ADMIN_API_KEY>
```

Jika `ADMIN_API_KEY` kosong, endpoint admin terbuka (mode development) dan
menulis peringatan ke konsol server.

## Mock vs Produksi

| Aspek            | Sekarang                                      | Rencana produksi                    |
| ---------------- | --------------------------------------------- | ----------------------------------- |
| Data             | **Prisma + PostgreSQL** (jadwal, keuangan, HRIS) | Lanjut: Redis untuk cache/mutex  |
| Anti double-booking | Mutex in-memory (`slot-lock.ts`)           | Redis `SETNX` dengan TTL            |
| Pembayaran       | Invoice tiruan (`xendit.service.ts`)          | Invoice asli via API Xendit         |
| Auth             | **NextAuth v5 + OTP WhatsApp + RBAC**         | Kirim OTP via WA asli (Baileys/Cloud API) |
| Foto absensi     | **Unggah nyata ke disk lokal** (`var/uploads`) | `STORAGE_PROVIDER=cloudinary`       |
| Sinkronisasi     | **Webhook n8n + retry + log** (`integration_logs`); antrean `syncedToSheets` + tombol Sinkron Sheets | Isi `N8N_WEBHOOK_*` → Google Sheets realtime |
| Refund           | **Otomatis dicatat di ledger** saat admin membatalkan booking PAID | Settle refund via API Xendit |

Migrasi data sudah berjalan: modul **jadwal, booking, kalender, keuangan, dan HRIS**
kini membaca/menulis lewat `src/lib/repo/*` (Prisma). Autentikasi pengguna juga
sudah di database (OTP WhatsApp). Sisa tahap produksi: Redis, Xendit asli, dan
pengiriman WhatsApp nyata.
