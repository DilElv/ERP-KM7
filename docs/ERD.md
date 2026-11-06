# ERD Aktual — KM7 Minisoccer ERP

Dokumen ini adalah **ERD sebenarnya** yang dipakai aplikasi (sumber kebenaran:
`prisma/schema.prisma`). PRD §6 memuat spesifikasi awal; beberapa tabel/kolom
ditambahkan saat implementasi dan dicatat di bagian [Selisih dengan PRD §6](#selisih-dengan-prd-6).

- Database: PostgreSQL
- ORM: Prisma
- Nama tabel di database memakai `snake_case` (lihat `@@map`), nama model
  Prisma memakai `PascalCase`.
- Semua primary key `id` bertipe `UUID` (`@default(uuid())`), kecuali disebutkan.

---

## 1. Diagram Relasi

```mermaid
erDiagram
  USER ||--o{ BOOKING : "memesan"
  USER ||--o| EMPLOYEE : "akun staf"
  USER ||--o{ EXTERNAL_REVENUE : "melaporkan"

  FIELD ||--o{ FIELD_SCHEDULE : "punya slot"
  FIELD ||--o{ BOOKING : "dipesan"

  BOOKING ||--o| PAYMENT : "pembayaran"
  BOOKING ||--o{ FIELD_SCHEDULE : "menempati slot"
  BOOKING ||--o| TRANSACTION : "ledger masuk"
  BOOKING ||--o| REVIEW : "ulasan"

  EXTERNAL_REVENUE ||--o| TRANSACTION : "ledger masuk"

  EMPLOYEE ||--o{ SHIFT : "jadwal"
  SHIFT ||--o| ATTENDANCE : "absensi"

  USER {
    uuid id PK
    string full_name
    string email UK "nullable"
    string phone UK
    string password_hash "nullable"
    enum role "USER|ADMIN|EMPLOYEE"
    bool is_active
    datetime created_at
    datetime updated_at
  }

  FIELD {
    uuid id PK
    string code UK "A|B"
    string name
    string dimensions
    string specs "nullable"
    bool is_active
    datetime created_at
  }

  PRICING_RULE {
    uuid id PK
    enum day_type "MONDAY|WEEKDAY|WEEKEND_HOLIDAY"
    int start_hour
    int end_hour
    int price_per_2_hours
  }

  HOLIDAY {
    uuid id PK
    date date UK
    string name
  }

  FIELD_SCHEDULE {
    uuid id PK
    uuid field_id FK
    date date
    int hour "0-23"
    enum status "AVAILABLE|BOOKED|BLOCKED"
    string booked_by "nullable"
    int price "nullable"
    string block_reason "nullable"
    uuid booking_id FK "nullable"
    datetime created_at
    datetime updated_at
  }

  BOOKING {
    uuid id PK
    string booking_code UK
    string idempotency_key UK "nullable"
    uuid user_id FK
    uuid field_id FK
    date booking_date
    int start_hour
    int end_hour
    int total_amount
    enum status "PENDING|PAID|CANCELLED|CLOSED_MANUAL"
    enum color_code "WHITE|BLACK|BLUE|RED"
    string booking_source "WEB|WHATSAPP|ADMIN_MANUAL"
    datetime expires_at "TTL bayar"
    datetime created_at
    datetime updated_at
  }

  PAYMENT {
    uuid id PK
    uuid booking_id FK,UK
    string xendit_invoice_id UK "nullable"
    string payment_url "nullable"
    string payment_method "nullable"
    int amount
    enum status "PENDING|PAID|EXPIRED|FAILED|REFUNDED"
    json raw_webhook "nullable"
    datetime paid_at "nullable"
    datetime created_at
    datetime updated_at
  }

  EXTERNAL_REVENUE {
    uuid id PK
    string type "PARKING|OTHERS"
    int amount
    string description
    string source "WHATSAPP_AI|ADMIN_MANUAL"
    string method "nullable"
    string status "nullable"
    string reported_by_phone
    uuid reported_by_id FK "nullable"
    date revenue_date
    string raw_message "nullable"
    bool synced_to_sheets
    datetime created_at
  }

  TRANSACTION {
    uuid id PK
    string type "BOOKING_REVENUE|EXTERNAL_REVENUE"
    uuid booking_id FK,UK "nullable"
    uuid external_revenue_id FK,UK "nullable"
    int amount "negatif = refund"
    string description
    string category
    string source "nullable"
    string method "nullable"
    string status "nullable"
    date transaction_date
    bool synced_to_sheets
    datetime created_at
  }

  EXPENSE {
    uuid id PK
    string category
    string description
    int amount
    string method
    string status "PENDING|VERIFIED"
    uuid actor_id "nullable"
    string actor_name "nullable"
    string proof_url "nullable"
    date expense_date
    bool synced_to_sheets
    datetime created_at
  }

  EMPLOYEE {
    uuid id PK
    uuid user_id FK,UK
    string position
    date join_date
    bool is_active
    datetime created_at
    datetime updated_at
  }

  SHIFT {
    uuid id PK
    uuid employee_id FK
    date shift_date
    string start_time "HH:MM"
    string end_time "HH:MM"
    string notes "nullable"
    datetime created_at
  }

  ATTENDANCE {
    uuid id PK
    uuid employee_id FK
    uuid shift_id FK,UK "nullable"
    date attendance_date
    datetime clock_in_at
    datetime clock_out_at "nullable"
    string clock_in_photo_url
    string clock_out_photo_url "nullable"
    float latitude "nullable"
    float longitude "nullable"
    enum status "PRESENT|LATE|ABSENT"
    datetime created_at
  }

  INTEGRATION_LOG {
    uuid id PK
    string provider "n8n|wa"
    string event
    string target_host "nullable"
    bool ok
    int http_status "nullable"
    int attempts
    int duration_ms "nullable"
    string message "nullable"
    json payload "nullable"
    datetime created_at
  }

  REVIEW {
    uuid id PK
    uuid booking_id FK,UK "nullable"
    string customer_name
    string customer_phone "nullable"
    int rating "1-5"
    string comment
    enum status "PENDING|APPROVED|REJECTED"
    string source "WEB|WHATSAPP|ADMIN"
    string reviewed_by "nullable"
    datetime reviewed_at "nullable"
    datetime created_at
  }

  AUDIT_LOG {
    uuid id PK
    uuid actor_id "nullable"
    string actor_name "nullable"
    string actor_role "nullable"
    string action
    string entity
    string entity_id "nullable"
    json metadata "nullable"
    string ip "nullable"
    datetime created_at
  }

  OTP_CODE {
    uuid id PK
    string phone
    string code_hash
    string purpose "LOGIN|VERIFY_PHONE"
    int attempts
    datetime expires_at
    datetime consumed_at "nullable"
    datetime created_at
  }
```

---

## 2. Kamus Tabel

| Tabel | Fungsi | Kunci/Indeks penting |
| --- | --- | --- |
| `users` | Akun admin, staf, dan pelanggan. Login tanpa password (OTP). | `phone` unik, `email` unik |
| `fields` | Dua lapangan (A, B) beserta spesifikasi. | `code` unik |
| `pricing_rules` | Rate Card resmi per 2 jam (referensi & seed). | unik `(day_type, start_hour, end_hour)` |
| `holidays` | Hari libur nasional → memakai tarif `WEEKEND_HOLIDAY`. | `date` unik |
| `field_schedules` | Slot per lapangan per jam per tanggal. Sumber kalender. | unik `(field_id, date, hour)`, indeks `(field_id, date, status)` |
| `bookings` | Header booking + TTL pembayaran + idempotensi. | `booking_code` unik, `idempotency_key` unik, indeks `(booking_date, status)` |
| `payments` | Invoice Xendit/mock dan status bayar. | `booking_id` unik, `xendit_invoice_id` unik |
| `external_revenues` | Setoran parkir/lain-lain (manual atau agen WA). | indeks `(revenue_date, type)` |
| `transactions` | Ledger uang masuk; refund dicatat negatif. | `booking_id`/`external_revenue_id` unik, indeks `(transaction_date, category)` |
| `expenses` | Pengeluaran operasional + bukti. | indeks `(expense_date, category)` |
| `employees` | Data kepegawaian, terhubung 1:1 ke `users`. | `user_id` unik |
| `employee_shifts` | Jadwal shift per karyawan per tanggal. | indeks `(employee_id, shift_date)` |
| `attendance` | Absensi selfie + anti-backdating. | `shift_id` unik, indeks `(attendance_date)`, `(employee_id, attendance_date)` |
| `integration_logs` | Riwayat push webhook n8n/Sheets/WA. | indeks `(created_at)`, `(ok, created_at)` |
| `reviews` | Ulasan pelanggan; hanya `APPROVED` tampil publik. | `booking_id` unik, indeks `(status, created_at)` |
| `audit_logs` | Jejak aksi admin (append-only dari aplikasi). | indeks `(created_at)`, `(action, created_at)` |
| `otp_codes` | OTP login (hash, TTL, percobaan). | indeks `(phone, created_at)` |

### Enum

| Enum | Nilai |
| --- | --- |
| `Role` | `USER`, `ADMIN`, `EMPLOYEE` |
| `BookingStatus` | `PENDING`, `PAID`, `CANCELLED`, `CLOSED_MANUAL` |
| `ScheduleSlotStatus` | `AVAILABLE`, `BOOKED`, `BLOCKED` |
| `SlotColorCode` | `WHITE`, `BLACK`, `BLUE`, `RED` |
| `PaymentStatus` | `PENDING`, `PAID`, `EXPIRED`, `FAILED`, `REFUNDED` |
| `AttendanceStatus` | `PRESENT`, `LATE`, `ABSENT` |
| `DayType` | `MONDAY`, `WEEKDAY`, `WEEKEND_HOLIDAY` |
| `ReviewStatus` | `PENDING`, `APPROVED`, `REJECTED` |

---

## 3. Selisih dengan PRD §6

Perubahan berikut **sudah ada di database** tetapi belum tertulis di PRD §6:

| Tambahan | Alasan |
| --- | --- |
| `otp_codes` | Login OTP WhatsApp (hash kode, TTL 5 menit, rate limit). |
| `expenses` | PRD v2 §7 memisahkan uang keluar dari `transactions` agar saldo bersih akurat. |
| `reviews` | PRD v2 §4/§9: ulasan harus dimoderasi sebelum tampil. |
| `audit_logs` | PRD v2 §2: jejak aksi admin. |
| `integration_logs` | Riwayat sinkronisasi n8n/Sheets + retry. |
| `PaymentStatus.REFUNDED` | Refund pembatalan booking (ledger dicatat negatif). |
| `payments.proof_url`, `payments.manual_note`, `payments.confirmed_by` | Konfirmasi pembayaran manual oleh admin (bukti transfer, catatan, dan nama verifikator). |
| `bookings.idempotency_key` | Cegah double-booking akibat klik ganda/retry. |
| `bookings.updated_at` | Melacak perubahan status/reschedule. |
| `field_schedules.booked_by`, `price`, `updated_at` | Data tampilan kalender & harga slot. |
| `external_revenues.synced_to_sheets`, `transactions.synced_to_sheets`, `expenses.synced_to_sheets` | Antrean push ke Google Sheets. |
| `transactions.amount` boleh negatif | Refund/pembatalan tidak boleh meninggalkan pendapatan hantu. |
| `external_revenues.type` memakai `String` (`PARKING`/`OTHERS`) | Kategori `CANTEEN` dihapus (keputusan K-9); tidak perlu enum DB. |

Catatan penting:

1. **`pricing_rules` adalah tabel referensi.** Runtime memakai mesin harga
   `src/modules/pricing/pricing.ts` (Rate Card v1.0) agar halaman publik dan
   perhitungan booking selalu identik. Mengubah isi tabel belum mengubah harga
   yang ditagih — lihat bagian "Keterbatasan" di `docs/FLOW_SISTEM.md`.
2. **`field_schedules` adalah sumber ketersediaan.** Slot `BOOKED`/`BLOCKED`
   adalah hold; pendapatan baru diakui saat `payments.status = PAID` dan satu
   baris `transactions` dibuat.
3. **Refund & penyesuaian memakai tanggal main** (`booking_date`), bukan tanggal
   transaksi, supaya laporan periode tidak berisi pendapatan fiktif.
