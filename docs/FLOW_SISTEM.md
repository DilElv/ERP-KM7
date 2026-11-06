# Flow Sistem — KM7 Minisoccer ERP

Dokumen ini menjelaskan **alur yang benar-benar berjalan** di aplikasi, supaya
bisa dicek manual setelah server dijalankan. ERD ada di `ERD.md`.

---

## 1. Menjalankan Server

Prasyarat: Node.js 20+, PostgreSQL berjalan, file `erp-web/.env` sudah diisi
(`DATABASE_URL`, `AUTH_SECRET`; sisanya opsional untuk mode mock).

```powershell
cd "D:\PROJECTS\ERP KM7\erp-web"
npm install
npm run db:generate
npm run db:push          # sinkronkan skema (aman, tanpa hapus data)
npm run dev:fast         # http://localhost:3000
```

> **Jangan** jalankan `npm run db:seed` tanpa izin — seed menghapus data demo
> (`transactions`, `field_schedules`, `external_revenues`) lalu mengisinya ulang.

Hentikan server: `Ctrl+C` di terminal, atau matikan proses pemilik port 3000.

### Akun demo (hasil seed)

| Peran | Nomor WhatsApp | Halaman |
| --- | --- | --- |
| Admin | `6280000000001` | `/login` → `/admin/dashboard` |
| Karyawan | `6281234567890` (Joko Susilo) | `/login` → `/employee/portal` |
| Karyawan | `6281298765432` (Bambang Wijaya) | idem |
| Karyawan | `6281311223344` (Siti Lestari) | idem |

Login memakai OTP. Pada `WA_PROVIDER="console"` kode muncul di respons
`POST /api/auth/otp` (`devCode`) dan di log server, jadi tidak perlu WhatsApp asli.

---

## 2. Arsitektur Singkat

```mermaid
flowchart LR
  P[Pengunjung] -->|booking| WEB[Next.js App Router]
  A[Admin] -->|dashboard| WEB
  E[Karyawan] -->|portal| WEB
  W[WhatsApp] -->|webhook| WEB
  X[Xendit] -->|callback| WEB

  WEB --> SVC[Service layer<br/>booking / analitik / HR / WA agent]
  SVC --> REPO[Repo Prisma]
  REPO --> DB[(PostgreSQL)]

  SVC -->|invoice| XENDIT[Xendit / mock]
  SVC -->|notifikasi| WA[wa-sender<br/>console / Baileys / Cloud API]
  SVC -->|push| SHEETS[n8n / Google Sheets]
```

Prinsip:

- **Route handler tipis**, logika di `src/modules/*` dan `src/lib/repo/*`.
- **Satu sumber harga** (`src/modules/pricing/pricing.ts`), satu sumber tanggal
  WIB (`src/lib/date.ts`).
- **Uang masuk hanya lewat ledger `transactions`**; uang keluar lewat `expenses`.
- **Aksi admin penting** dicatat ke `audit_logs` (kegagalan audit tidak
  menggagalkan aksi bisnis).

---

## 3. Flow Booking & Pembayaran

### 3.1 Pelanggan memesan

1. Buka `/jadwal-tarif`, pilih lapangan, tanggal, jam, isi nama/WA.
2. Form memanggil `POST /api/v1/bookings`.
3. Server memvalidasi aturan (jam operasional, tanggal WIB, minimal H-1, dsb.).
4. `createBookingAtomic` berjalan dalam transaksi **Serializable**:
   - cek slot masih `AVAILABLE`,
   - buat `Booking` (`PENDING`, `expiresAt = now + 30 menit`),
   - tandai `field_schedules` menjadi `BOOKED`,
   - buat `Payment` (`PENDING`) + invoice Xendit (mock bila key kosong),
   - simpan `idempotency_key` (SHA-256) agar klik ganda tidak membuat 2 booking.
5. Pelanggan menerima `paymentUrl` + notifikasi WhatsApp berisi batas waktu.

```mermaid
sequenceDiagram
  participant P as Pelanggan
  participant API as POST /api/v1/bookings
  participant DB as PostgreSQL
  participant X as Xendit
  participant W as WhatsApp

  P->>API: data booking
  API->>DB: transaksi Serializable (slot + booking + payment)
  API->>X: createInvoice
  X-->>API: invoiceUrl / mock
  API->>W: "Selesaikan dalam 30 menit"
  API-->>P: 201 { bookingCode, paymentUrl }
```

### 3.2 Pembayaran lunas

- Xendit memanggil `POST /api/webhooks/xendit`.
- Bila `XENDIT_CALLBACK_TOKEN` diset, header callback wajib cocok.
- Status `PAID`/`SETTLED` memicu, dalam satu alur:
  1. `payments.status = PAID`,
  2. `bookings.status = PAID`,
  3. **satu** baris `transactions` (`BOOKING_LAPANGAN`, nominal positif),
  4. `audit_logs` (`BOOKING_PAID`),
  5. notifikasi WhatsApp "pembayaran diterima",
  6. push n8n/Sheets (bila dikonfigurasi).
- Webhook bersifat idempoten: callback berulang tidak menggandakan ledger.

### 3.2a Konfirmasi pembayaran manual (tanpa payment gateway)

Selama Xendit belum aktif, admin dapat menandai booking `PENDING` menjadi lunas
dari tab **Kalender** di dashboard:

- Tombol **Tandai Lunas** → pilih metode (`TRANSFER`, `TUNAI`, `QRIS_MANUAL`,
  `LAINNYA`), unggah bukti (opsional), dan isi catatan verifikasi.
- Endpoint: `POST /api/v1/bookings/:code/confirm-payment`.
- Hanya booking `PENDING` yang masih aktif yang boleh dikonfirmasi; booking
  `CANCELLED`/kedaluwarsa ditolak.
- Efeknya sama dengan callback gateway: `payments.status = PAID`, booking
  `PAID`, satu baris ledger `BOOKING_REVENUE`, audit
  `BOOKING_PAYMENT_CONFIRMED`, notifikasi WhatsApp, dan sinkron n8n/Sheets.
- Bukti tersimpan di `payments.proofUrl` dan ditampilkan sebagai tautan
  **Lihat bukti** pada baris booking yang sudah lunas.

### 3.3 Slot kedaluwarsa

- Setiap kali kalender/daftar booking dibaca, `releaseExpiredHolds()` melepas
  slot `PENDING` yang lewat 30 menit dan menandai `Payment`/`Booking` gagal.
- Tidak butuh cron terpisah untuk pengembangan; di produksi tetap disarankan
  scheduler berkala.

---

## 4. Flow Admin — Kalender & Booking

Tab **Kalender** di `/admin/dashboard`:

| Aksi | Endpoint | Efek |
| --- | --- | --- |
| Lihat slot | `GET /api/v1/calendar?date=YYYY-MM-DD` | Slot A/B + status + pemesan |
| Blokir/buka slot | `PATCH /api/v1/calendar` | `BLOCKED` + alasan, audit `SLOT_BLOCK` |
| Daftar booking tanggal | `GET /api/v1/bookings?scope=admin&date=` | Termasuk kode, status, total |
| Batalkan booking | `POST /api/v1/bookings/:code/cancel` | Slot dilepas; bila sudah PAID dibuat refund negatif di ledger + WA |
| Pindah jadwal | `POST /api/v1/bookings/:code/reschedule` | Slot lama dilepas, slot baru di-hold; **hanya bila total biaya sama** |
| Kelola hari libur | `GET/POST/DELETE /api/v1/holidays` | Tanggal libur memakai tarif `WEEKEND_HOLIDAY` |

**Aturan reschedule:** booking `PAID` hanya boleh pindah bila harga slot baru
sama. Bila berbeda, admin harus membatalkan (refund otomatis) lalu membuat
booking baru — supaya ledger tidak berisi piutang fiktif.

---

## 5. Flow Keuangan

Tab **Keuangan**:

```mermaid
flowchart TD
  B[Booking PAID] -->|webhook| T[(transactions +)]
  P[Setoran parkir / lain] -->|admin atau agen WA| T
  C[Pembatalan booking PAID] -->|refund| T2[(transactions −)]
  E[Pengeluaran + bukti] --> X[(expenses)]
  T --> S[Ringkasan periode]
  T2 --> S
  X --> S
  S --> R[Saldo bersih = masuk − keluar]
  S --> EXP[Export CSV / Excel / PDF]
  T --> SYNC[Sync Google Sheets]
  X --> SYNC
```

- **Pendapatan** hanya dari `transactions` berstatus `PAID`/`VERIFIED`.
  Slot `BOOKED` yang belum dibayar **bukan** pendapatan.
- **Pengeluaran** dicatat di `expenses` (kategori, metode, bukti opsional).
- **Ringkasan** `GET /api/v1/analytics/summary` mendukung:
  - `?date=YYYY-MM-DD` (harian),
  - `?start=&end=&period=WEEKLY|MONTHLY` (7 hari / bulan berjalan).
- **Export** `GET /api/v1/analytics/export?start=&end=&format=csv|xlsx|pdf`
  mengikuti periode yang dipilih; pengeluaran tampil negatif dan ada baris
  **TOTAL BERSIH**.
- **Sync Sheets** `POST /api/v1/analytics/sync` mendorong baris yang belum
  tersinkron. Tanpa `N8N_WEBHOOK_SHEETS`, mode mock (tidak menandai tersinkron).
  Antrean terlihat di `GET /api/v1/analytics/sync`.
- **Riwayat integrasi** `GET /api/v1/automation/logs`.

---

## 6. Flow HRIS (Karyawan, Shift, Absensi)

### 6.1 Admin

1. Tab **HRIS** → tambah karyawan (`POST /api/v1/hris/employees`).
   Akun `User` role `EMPLOYEE` dibuat otomatis berdasarkan nomor WA.
2. Klik **Atur Shift** pada kartu karyawan → pilih tanggal & jam.
   - `POST /api/v1/hris/shifts` (audit `SHIFT_SET`),
   - `DELETE /api/v1/hris/shifts?employeeId=&date=` (audit `SHIFT_DELETE`,
     ditolak bila shift sudah punya absensi).
3. Lihat rekap kehadiran & export Excel/PDF:
   `GET /api/v1/hris/attendance/export?date=&format=`.

### 6.2 Karyawan

1. Login OTP → `/employee/portal`.
2. Portal memuat `GET /api/v1/hris/me` (profil, absensi hari ini, shift 7 hari).
3. Clock-in: unggah selfie (`POST /api/v1/uploads`) lalu
   `POST /api/v1/hris/clock-in`.
   - identitas **selalu** dari sesi login (tidak bisa absen atas nama orang lain),
   - timestamp perangkat divalidasi ±5 menit terhadap server,
   - setelah 08:15 WIB berstatus `LATE`.
4. Clock-out: `POST /api/v1/hris/clock-out`.
5. Shift hanya read-only bagi karyawan.

```mermaid
flowchart LR
  L[Login OTP] --> S{Sesi role}
  S -->|ADMIN| D[Dashboard admin]
  S -->|EMPLOYEE| E[Portal karyawan]
  E --> U[Upload selfie]
  U --> CI[Clock-in + validasi waktu]
  CI --> CO[Clock-out]
  D --> M[CRUD karyawan + atur shift]
  M --> E
```

---

## 7. Flow Login & Hak Akses

1. `POST /api/auth/otp` → kode 6 digit (hash HMAC, TTL 5 menit, maks. 5
   percobaan, jeda 60 detik, maks. 5 kirim/jam per nomor).
2. Halaman `/login` memverifikasi lewat NextAuth (`src/auth.ts`).
3. `src/middleware.ts` menjaga:
   - `/admin/*` → hanya `ADMIN`,
   - `/employee/*` → `EMPLOYEE` atau `ADMIN`.
4. Endpoint admin menerima **sesi admin** atau header `x-api-key` /
   `Authorization: Bearer <ADMIN_API_KEY>`.
   Di development tanpa `ADMIN_API_KEY`, endpoint admin terbuka (mudah dites).
   **Wajib diisi saat produksi.**

---

## 8. Flow WhatsApp

### 8.1 Agen (inbound)

1. Pada mode **Baileys**, `wa-gateway` menerima chat pribadi masuk lalu
   meneruskannya ke `POST /api/v1/wa/inbound` melalui loopback + Bearer token.
   Pesan dari nomor gateway sendiri, grup, status, dan broadcast diabaikan.
2. Pada mode Cloud API, Meta dapat memanggil `POST /api/webhooks/whatsapp`;
   bila `WA_APP_SECRET` diset, signature `x-hub-signature-256` diverifikasi.
3. `processWhatsAppMessage` menjalankan agen + tool:
   - cek ketersediaan slot,
   - buat booking,
   - lapor setoran parkir (menulis `external_revenues` + `transactions`),
   - cek status pesanan (membaca database).
4. Balasan Baileys dikirim kembali ke chat asal; balasan mode webhook dikirim
   lewat `sendWhatsAppMessage` (console/Baileys/Cloud API).
5. Laporan keuangan hanya dilayani untuk nomor di `WA_FINANCE_PHONES`
   (nomor pelapor diambil dari sesi/webhook, bukan dari teks pesan).
6. Payload uji `{ from, text }` hanya diterima di luar produksi.
7. **Fallback tanpa LLM:** bila `GOOGLE_GENERATIVE_AI_API_KEY` kosong, agen
   tetap menjawab cek slot, tarif, status booking, pembuatan booking, dan
   laporan parkir langsung dari database. Topik di luar layanan KM7 ditolak
   dengan sopan.
8. **Simulator dashboard:** tab **WhatsApp AI Sim** memanggil
   `POST /api/v1/wa/simulate` sehingga memakai agen + database asli. Balasan
   simulator tidak dikirim keluar ke WhatsApp.
9. **Eskalasi manusia:** setiap balasan bot nyata menyertakan opsi `ADMIN`.
   Saat pelanggan mengirim `ADMIN`/`CS`/`OPERATOR`, bot dihentikan untuk nomor
   tersebut, seluruh akun ADMIN aktif diberi notifikasi, dan pelanggan dapat
   mengaktifkan kembali bot dengan mengirim `BOT`.

### 8.2 Notifikasi (outbound)

Dikirim otomatis pada: booking dibuat, pembayaran lunas, pembatalan, reschedule,
dan OTP login. Semua lewat `src/modules/wa/wa-sender.ts`.

---

## 9. Flow Ulasan

1. Pelanggan mengirim ulasan di `/ulasan` → `POST /api/v1/reviews`
   (status awal `PENDING`, belum tampil).
2. Admin membuka tab **Ulasan** → setujui/tolak
   (`PATCH /api/v1/reviews/:id`).
3. Hanya `APPROVED` yang tampil di `/ulasan` beserta statistik nyata.
4. Satu booking hanya boleh punya satu ulasan (guard + unique index).

---

## 10. Audit Log

Dicatat untuk aksi yang mengubah data penting:

| Aksi | Contoh |
| --- | --- |
| `SLOT_BLOCK` | blokir/buka slot |
| `BOOKING_CANCEL` / `BOOKING_RESCHEDULE` / `BOOKING_PAID` | perubahan booking |
| `EXPENSE_CREATE` / `EXPENSE_DELETE` | pengeluaran |
| `EMPLOYEE_CREATE` / `EMPLOYEE_UPDATE` | karyawan |
| `SHIFT_SET` / `SHIFT_DELETE` | jadwal shift |
| `REVIEW_UPDATE` | moderasi ulasan |
| `HOLIDAY_CREATE` / `HOLIDAY_DELETE` | hari libur |

Lihat di tab **Audit** (`GET /api/v1/audit?limit=50`).

---

## 11. Peta Endpoint

| Area | Endpoint |
| --- | --- |
| Auth | `POST /api/auth/otp`, `/api/auth/[...nextauth]` |
| Booking publik | `GET/POST /api/v1/bookings` |
| Booking admin | `GET /api/v1/bookings?scope=admin`, `POST /:code/cancel`, `POST /:code/reschedule` |
| Kalender | `GET/PATCH /api/v1/calendar` |
| Harga & libur | `GET /api/v1/pricing`, `GET/POST/DELETE /api/v1/holidays` |
| Keuangan | `GET /api/v1/analytics/summary`, `/transactions`, `/expenses`, `/external-revenue`, `/export`, `GET/POST /api/v1/analytics/sync` |
| HRIS | `GET/POST /api/v1/hris/employees`, `PATCH /api/v1/hris/employees/:id`, `GET/POST/DELETE /api/v1/hris/shifts`, `GET/POST /api/v1/hris/clock-in|clock-out`, `GET /api/v1/hris/me`, `GET /api/v1/hris/attendance`, `GET /api/v1/hris/attendance/export` |
| Ulasan | `GET/POST /api/v1/reviews`, `PATCH/DELETE /api/v1/reviews/:id` |
| Audit | `GET /api/v1/audit` |
| Integrasi | `GET /api/v1/automation/logs`, `POST /api/v1/automation/test`, `GET /api/v1/wa/status` |
| Upload | `POST /api/v1/uploads`, `GET /api/v1/uploads/[...path]` |
| Webhook | `POST /api/webhooks/xendit`, `GET/POST /api/webhooks/whatsapp` |

---

## 12. Checklist Uji Manual

1. **Publik** — buka `/`, `/tentang`, `/fasilitas`, `/jadwal-tarif`, `/ulasan`,
   `/lokasi`. Semua tautan navbar/footer harus jalan.
2. **Booking** — pesan slot di `/jadwal-tarif` → dapat kode + link bayar.
   Cek `/admin/dashboard` tab Kalender: slot jadi terisi.
3. **Pembayaran mock** — kirim callback:
   ```powershell
   Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/webhooks/xendit `
     -ContentType "application/json" `
     -Body '{"externalId":"<bookingCode>","status":"PAID","paid_amount":200000}'
   ```
   Harapan: booking `PAID`, muncul 1 baris di Keuangan, WA log "lunas".
4. **Reschedule** — pindah ke slot dengan harga sama → sukses; harga berbeda → 409.
5. **Pembatalan** — batalkan booking PAID → slot bebas, ledger punya baris
   refund negatif, WA batal terkirim.
6. **Pengeluaran** — tambah pengeluaran + bukti → saldo bersih turun, bukti bisa dibuka.
7. **Hari libur** — tambah tanggal libur → harga otomatis `WEEKEND_HOLIDAY`.
8. **Laporan** — toggle Harian / 7 Hari / Bulan Ini → angka berubah; export
   CSV/Excel/PDF mengikuti periode.
9. **Sync Sheets** — klik **Sinkron Sheets** (mock: pesan mode mock).
10. **HRIS** — tambah karyawan → **Atur Shift** → login akun karyawan →
    clock-in selfie → clock-out; cek rekap admin & export.
11. **Ulasan** — kirim ulasan → belum tampil di `/ulasan` → setujui di admin →
    tampil.
12. **Audit** — semua aksi di atas muncul di tab Audit.

---

## 13. Keterbatasan yang Masih Ada (jujur)

| Hal | Status | Dampak |
| --- | --- | --- |
| `ADMIN_API_KEY` kosong | mode dev terbuka | **Isi sebelum produksi.** |
| `XENDIT_SECRET_KEY` kosong | invoice mock | Pembayaran nyata belum aktif. |
| `XENDIT_CALLBACK_TOKEN` kosong | callback tidak diverifikasi | **Isi sebelum produksi.** |
| `N8N_WEBHOOK_SHEETS` kosong | sync mode mock | Sheets belum benar-benar terisi. |
| `WA_APP_SECRET` kosong | signature webhook tidak dicek | Isi bila memakai Cloud API. |
| `WA_FINANCE_PHONES` kosong | laporan keuangan via WA ditolak | Isi nomor admin/staf keuangan. |
| Mutex booking in-memory | cukup untuk 1 instance | Multi-instance perlu Redis/DB lock. |
| `pricing_rules` tidak dibaca runtime | harga dari Rate Card v1.0 | Ubah harga harus lewat kode (sesuai instruksi). |
| `ABSENT` belum diisi otomatis | butuh scheduler harian | Karyawan tanpa absen tidak ditandai. |
| Sync Sheets satu arah (push) | belum pull | Perubahan manual di Sheets tidak kembali ke DB. |
| CSP belum dipasang | ada header dasar | Perlu nonce bila ingin CSP ketat. |
