# Product Requirement Document (PRD) — KM7 Minisoccer Management System & Mini-ERP

**Pengelola:** PT Manasya Anugerah Sejahtera
**Versi:** 1.1 (koreksi & klarifikasi atas v1.0.0)
**Status:** Aktif — *single source of truth* (SSOT)
**Tanggal:** 15 Oktober 2026

> Dokumen ini adalah hasil **pembacaan + koreksi** atas `product_requirement_document.md` v1.0.0.
> Bagian yang dikoreksi/diklarifikasi ditandai **`[KOREKSI]`** / **`[KLARIFIKASI]`**.
> **Rule #1 tetap berlaku:** struktur & angka Pricelist tidak boleh diubah tanpa instruksi eksplisit.

---

## 0. Ringkasan Koreksi v1.0.0 → v1.1

| # | Lokasi | Isu pada v1.0.0 | Koreksi v1.1 |
| --- | --- | --- | --- |
| K-1 | §3 | Tabel harga berlabel "per 2 jam" tetapi satuan booking tidak pernah dinyatakan (apakah minimal 2 jam?). | Rate Card **per 2 jam**; customer **boleh booking per jam**, tarif per jam = harga 2 jam **÷ 2** (pro-rata). |
| K-2 | §2.2 | Jam ganjil=BLUE, genap=RED berpotensi disalah-artikan sebagai *aturan harga*. | Warna ganjil/genap adalah **penanda visual slot** saja, **bukan** penentu harga. |
| K-3 | §2/§3 | Jam operasional tidak eksplisit; kode lama memakai 07:00–23:00. | Jam operasional resmi **06:00–24:00** (slot 06:00 s/d 23:00, 18 slot/hari/lapangan). |
| K-4 | §3 | "Libur Nasional" dipakai di tabel harga tetapi tidak ada sumber data libur. | Tambah tabel **`holidays`**; tanggal libur diperlakukan sama seperti Sabtu–Minggu. |
| K-5 | §6 | ERD `users.role` = `USER/ADMIN/EMPLOYEE`, kode memakai `CUSTOMER`. | Enum role diselaraskan menjadi **`USER` / `ADMIN` / `EMPLOYEE`**. |
| K-6 | §6 | Status booking PRD `PENDING/PAID/CANCELLED/CLOSED_MANUAL` tanpa status kedaluwarsa padahal ada payment expiry. | Status booking mengikuti PRD; status **`EXPIRED`** ditaruh di entitas `payments` (bukan bookings). |
| K-7 | §6 | `pricing_rules` ada di ERD tetapi tidak ada di implementasi; harga malah dihardcode per lapangan. | Tabel **`pricing_rules`** menjadi sumber tunggal harga (di-*seed* dari Rate Card). Harga **tidak** lagi per-lapangan. |
| K-8 | §2.2/§6 | Export disebut "PDF, CSV, Excel"; implementasi hanya CSV. | **Gap** dicatat (lihat §8) — target: PDF, CSV, Excel. |
| K-9 | §5/§6 | `external_revenues.source ENUM('PARKING','OTHER')` sedangkan operasional mengenal **Kantin**. | Diperluas menjadi **`PARKING` / `OTHERS`**; **Kantin TIDAK masuk pendapatan** (keputusan final §9). |
| K-10 | §6 | ERD `bookings.start_time/end_time` bertipe `TIME`; implementasi memakai indeks jam (integer). | Disepakati slot = **1 jam**, disimpan sebagai **integer jam** (0–23) agar konsisten dengan aturan warna ganjil/genap. Representasi `TIME` di ERD dianggap ekuivalen. |
| K-11 | §6 | PRD tidak mendefinisikan tabel `payments`, `employees`, `transactions`. | Ditambahkan sebagai perluasan (kebutuhan integrasi Payment Gateway, HRIS, & ledger). |
| K-12 | §5 | Redis Mutex "wajib"; implementasi memakai in-memory lock. | Untuk **development** boleh in-memory; **produksi wajib Redis**. Dicatat sebagai gap (§8). |

---

## 1. Project Overview & Objective

Dokumen ini menjadi *single source of truth* (SSOT) untuk sistem manajemen operasional & booking lapangan **KM7 Minisoccer**. Sistem terdiri dari:

1. **Public Web / Customer Booking App** (mobile-first)
2. **Core ERP & Admin Dashboard** (schedule, finance, HRIS)
3. **Employee Portal** (shift & attendance)
4. **WhatsApp Conversational AI Agent & Automation Engine** (booking & pencatatan keuangan real-time)

---

## 2. Target Roles & Access Control (RBAC)

### 2.1 USER / CUSTOMER
- **Akses:** Web/App publik (tanpa login berat — via WhatsApp/OTP) & WhatsApp Chat.
- **Fungsi:** melihat ketersediaan slot **2 lapangan** real-time; reservasi & bayar otomatis (QRIS/VA); menerima bukti reservasi digital.

### 2.2 ADMIN / MANAGEMENT
- **Akses:** ERP Web Dashboard (desktop-first).
- **Fungsi:**
  - **Visual Schedule Management** — Kalender Lapangan A & B dalam satu tampilan, dengan indikator warna:
    - `WHITE` = Available / Kosong
    - `BLACK` = Closed / Maintenance / Libur (ditutup manual Admin)
    - `BLUE` = Booked pada **Jam Ganjil** (17.00, 19.00, 21.00, 23.00)
    - `RED` = Booked pada **Jam Genap** (16.00, 18.00, 20.00, 22.00)
    - **`[KOREKSI K-2]`** Warna **hanya penanda**, bukan penentu harga.
  - **Financial & Revenue Analytics** — rekap harian/mingguan/bulanan dari sewa lapangan + pendapatan eksternal.
  - **Export Data** — PDF, CSV, Excel. *(gap: implementasi baru CSV — §8)*
  - **Employee Management** — CRUD karyawan, jadwal shift, pemantauan absensi.

### 2.3 KARYAWAN / STAFF
- **Akses:** Web mobile / Portal Karyawan.
- **Fungsi:** **Shift Viewer** (jadwal pribadi) & **Attendance** (Clock-In/Out berbasis timestamp + upload foto, **anti-backdate**).

---

## 3. Dynamic Pricing Matrix Rules (KM7 Rate Card)

Semua kalkulasi sewa (Web/ERP/WhatsApp AI) **WAJIB** merujuk tabel berikut. **`[KOREKSI K-1]`** Harga dinyatakan **per 2 jam**; booking per jam dihitung **pro-rata (÷2)**.

| Jam / Slot | Senin (*I Like Monday*) | Selasa – Jumat | Sabtu – Minggu & Libur Nasional |
| --- | --- | --- | --- |
| **06.00 – 16.00** *(Regular Day)* | Rp 640.000 | Rp 640.000 | Rp 1.650.000 (06–10) / Rp 1.350.000 (10–16) |
| **16.00 – 22.00** *(Prime Time)* | **Rp 1.560.000** | **Rp 1.760.000** | **Rp 1.760.000** |
| **22.00 – 24.00** *(Late Night)* | **Rp 1.560.000** | **Rp 1.440.000** | **Rp 1.760.000** |

### 3.1 Aturan turunan (hasil klarifikasi)
- **`[KLARIFIKASI K-1]`** Tarif per jam = `harga per 2 jam ÷ 2`.
- Booking dapat dilakukan **per jam** (1, 2, 3, … jam). Total = jumlah tarif tiap jam yang dipesan.
- **Tipe hari**:
  - `MONDAY` — hari Senin.
  - `WEEKDAY` — Selasa s/d Jumat.
  - `WEEKEND_HOLIDAY` — Sabtu, Minggu, **dan** Hari Libur Nasional.
- **Jam operasional:** **06:00–24:00** (`[KOREKSI K-3]`). Slot dibentuk per jam: 06:00–07:00 … 23:00–24:00 → **18 slot/lapangan/hari**.
- **Sumber tunggal harga:** modul `src/modules/pricing/pricing.ts` (di-DB: tabel `pricing_rules`). Dilarang menulis ulang angka tarif di tempat lain.

---

## 4. Automation & AI Agent Workflow (WhatsApp & Financials)

### 4.1 Conversational WhatsApp AI (Agentic Workflow)
- **Tipe Agent:** LLM Natural Conversational Agent (Gemini/OpenAI via Vercel AI SDK).
- **Behavior:** Bahasa Indonesia santai & ramah — **bukan** bot menu angka/template kaku.
- **Tool Calling:**
  1. `check_slot_availability(date, time, field_id)` → status dari DB.
  2. `generate_booking_link(user_phone, slot_details)` → draft reservasi & link pembayaran.
  3. `parse_external_revenue(text)` → mengenali laporan pemasukan luar (mis. *"Parkir Pagi: 150.000"*).

### 4.2 Automated Financial Pipeline & Google Sheet Sync
- Setiap booking `PAID` memicu Webhook (n8n/Make/Direct API) ke **Google Sheets Master Financial Ledger**.
- **External Revenue:**
  1. Petugas parkir kirim chat WA ke nomor Bot (mis. *"Pemasukan Parkir Shift 1 Rp 150.000"*).
  2. WA AI mengenali *intent* → memanggil API Webhook.
  3. Data diteruskan ke Google Sheet kolom `PARKING_INCOME`.
  4. Admin ERP menarik data untuk **Total Consolidated Revenue** (Sewa Lapangan + Eksternal).

---

## 5. Technical Architecture & Recommended Stack

| Area | Teknologi |
| --- | --- |
| Frontend ERP & Public Web | Next.js (React 19), Tailwind CSS |
| Backend API | Next.js API Routes (Node.js) |
| Database | PostgreSQL + Prisma ORM |
| Concurrency & Locking | Redis Mutex Lock **`[KOREKSI K-12]`** (dev: in-memory, prod: Redis) |
| Payment Gateway | Xendit (QRIS, VA) |
| Automation / Webhook | n8n / Make.com |
| WhatsApp Provider | WhatsApp Business Cloud API |

---

## 6. Database Schema (ERD Specification) — diselaraskan

> **Catatan implementasi:** ERD aktual (termasuk tabel `expenses`, `reviews`,
> `audit_logs`, `integration_logs`, `otp_codes`, dan kolom tambahan) ada di
> [`docs/ERD.md`](./ERD.md). Dokumen ini mempertahankan spesifikasi awal PRD.

```sql
-- Users & Roles  [KOREKSI K-5]
TABLE users (
  id UUID PRIMARY KEY,
  full_name VARCHAR(255),
  email VARCHAR(255) UNIQUE NULL,
  phone VARCHAR(20) UNIQUE,
  password_hash TEXT NULL,
  role ENUM('USER', 'ADMIN', 'EMPLOYEE'),   -- USER (bukan CUSTOMER)
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP
);

-- Fields
TABLE fields (
  id UUID PRIMARY KEY,
  code VARCHAR(5) UNIQUE,                   -- 'A', 'B'
  name VARCHAR(50),                          -- 'Lapangan A', 'Lapangan B'
  dimensions VARCHAR(20),
  specs VARCHAR(255),
  is_active BOOLEAN DEFAULT TRUE
);

-- Pricing Rules  [KOREKSI K-7]
TABLE pricing_rules (
  id UUID PRIMARY KEY,
  day_type ENUM('MONDAY', 'WEEKDAY', 'WEEKEND_HOLIDAY'),
  start_hour INT,
  end_hour INT,
  price_per_2_hours INT,
  UNIQUE (day_type, start_hour, end_hour)
);

-- Hari Libur Nasional  [KOREKSI K-4]
TABLE holidays (
  id UUID PRIMARY KEY,
  date DATE UNIQUE,
  name VARCHAR(120)
);

-- Field Schedule (grid slot)  [KOREKSI K-10]
TABLE field_schedules (
  id UUID PRIMARY KEY,
  field_id UUID REFERENCES fields(id),
  date DATE,
  hour INT,                                  -- 0-23
  status ENUM('AVAILABLE', 'BOOKED', 'BLOCKED'),
  block_reason VARCHAR(255) NULL,
  booking_id UUID NULL,
  UNIQUE (field_id, date, hour)
);

-- Bookings  [KOREKSI K-6]
TABLE bookings (
  id UUID PRIMARY KEY,
  booking_code VARCHAR(50) UNIQUE,
  user_id UUID REFERENCES users(id),
  field_id UUID REFERENCES fields(id),
  booking_date DATE,
  start_hour INT,                            -- setara start_time TIME
  end_hour INT,                              -- setara end_time TIME
  total_amount INT,
  status ENUM('PENDING', 'PAID', 'CANCELLED', 'CLOSED_MANUAL'),
  color_code ENUM('WHITE', 'BLACK', 'BLUE', 'RED') NULL,
  booking_source VARCHAR(20),                -- WEB | WHATSAPP | ADMIN_MANUAL
  expires_at TIMESTAMP,
  created_at TIMESTAMP
);

-- Payments (perluasan)  [KOREKSI K-11]
TABLE payments (
  id UUID PRIMARY KEY,
  booking_id UUID UNIQUE REFERENCES bookings(id),
  xendit_invoice_id VARCHAR(120) UNIQUE NULL,
  payment_url TEXT NULL,
  payment_method VARCHAR(40) NULL,
  amount INT,
  status ENUM('PENDING', 'PAID', 'EXPIRED', 'FAILED'),
  raw_webhook JSONB NULL,
  paid_at TIMESTAMP NULL
);

-- Employees (perluasan HRIS)  [KOREKSI K-11]
TABLE employees (
  id UUID PRIMARY KEY,
  user_id UUID UNIQUE REFERENCES users(id),
  position VARCHAR(80),
  join_date DATE,
  is_active BOOLEAN DEFAULT TRUE
);

TABLE employee_shifts (
  id UUID PRIMARY KEY,
  employee_id UUID REFERENCES employees(id),
  shift_date DATE,
  start_time VARCHAR(5),
  end_time VARCHAR(5),
  notes VARCHAR(255) NULL
);

TABLE attendance (
  id UUID PRIMARY KEY,
  employee_id UUID REFERENCES employees(id),
  shift_id UUID UNIQUE NULL REFERENCES employee_shifts(id),
  attendance_date DATE,
  clock_in_at TIMESTAMP,
  clock_out_at TIMESTAMP NULL,
  clock_in_photo_url TEXT,
  clock_out_photo_url TEXT NULL,
  latitude DOUBLE PRECISION NULL,
  longitude DOUBLE PRECISION NULL,
  status ENUM('PRESENT', 'LATE', 'ABSENT')
);

-- External Revenue  [KOREKSI K-9]
TABLE external_revenues (
  id UUID PRIMARY KEY,
  type ENUM('PARKING', 'CANTEEN', 'OTHERS'),
  amount INT,
  description VARCHAR(255),
  reported_by_phone VARCHAR(20),
  reported_by_id UUID NULL REFERENCES users(id),
  revenue_date DATE,
  raw_message TEXT NULL,
  synced_to_sheets BOOLEAN DEFAULT FALSE
);

-- Transaction ledger (perluasan)  [KOREKSI K-11]
TABLE transactions (
  id UUID PRIMARY KEY,
  type VARCHAR(30),                          -- BOOKING_REVENUE | EXTERNAL_REVENUE
  booking_id UUID UNIQUE NULL,
  external_revenue_id UUID UNIQUE NULL,
  amount INT,
  description VARCHAR(255),
  category VARCHAR(30),                      -- BOOKING | PARKING | CANTEEN
  transaction_date DATE,
  synced_to_sheets BOOLEAN DEFAULT FALSE
);
```

---

## 7. Guidelines for AI Agents Coding This Project

1. **Rule #1:** Jangan mengubah struktur *Pricelist* tanpa instruksi eksplisit dari PRD ini.
2. **Rule #2:** Logika jadwal mendukung **2 lapangan independen** dalam **1 view layout** kalender.
3. **Rule #3:** Selalu gunakan *type safety* (TypeScript) dan *error handling* pada webhook & payment gateway.
4. **Rule #4:** Terapkan pemicu locking saat membuat transaksi booking agar tidak terjadi tabrakan slot waktu.

---

## 8. Gap Analysis (v1.1)

| Gap | Deskripsi | Prioritas |
| --- | --- | --- |
| G-1 | Export baru CSV; **PDF & Excel** belum ada. | Tinggi |
| G-2 | Locking masih in-memory; **Redis Mutex** belum terpasang. | Tinggi (produksi) |
| G-3 | Auth **OTP/WhatsApp login + RBAC** berbasis sesi belum ada (admin masih pakai API key). | Tinggi |
| G-4 | **Employee CRUD + penjadwalan shift** baru read-only. | Sedang |
| G-5 | Attendance masih mock (belum pakai kamera/geo & anti-backdate nyata). | Sedang |
| G-6 | Integrasi nyata Xendit, WhatsApp Cloud API, n8n, Google Sheets masih *adapter mock*. | Sedang |
| G-7 | Data operasional masih **mock in-memory**; migrasi baca/tulis ke PostgreSQL/Prisma belum dilakukan. | Tinggi |

---

## 9. Keputusan Final (terkonfirmasi)

**Keputusan (terkonfirmasi):**
- Harga: pakai Rate Card apa adanya; booking per jam pro-rata. **`[K-1]`**
- Warna ganjil/genap: penanda visual saja, bukan penentu harga. **`[K-2]`**
- Jam operasional 06:00–24:00. **`[K-3]`**
- **Pendapatan = Booking Lapangan + Parkir saja.** Kategori eksternal final: **`PARKING`** & **`OTHERS`**. **Kantin DIHAPUS** dari kategori pendapatan. **`[K-9 → SELESAI]`**
- **Rate Card berlaku sama untuk Lapangan A & B** (tidak ada harga berbeda per lapangan). **`[Q-2 → SELESAI]`**
- **Tidak ada paket Member/langganan bulanan** — fitur dihapus. **`[Q-3 → SELESAI]`**
- Strategi data: mulai dari mock, sekaligus menyiapkan PostgreSQL + Prisma, lalu **migrasi bertahap ke Prisma** (Fase a).

**Pertanyaan terbuka:** (tidak ada saat ini)

---

## 10. Peta Implementasi (Status Repo)

| Modul | Lokasi | Status |
| --- | --- | --- |
| Mesin harga (Rate Card) | `src/modules/pricing/pricing.ts` | ✅ Terpasang |
| Booking + locking | `src/modules/booking/booking.service.ts`, `slot-lock.ts` | ✅ (in-memory) |
| Logika warna slot | `src/modules/calendar/color-logic.ts` | ✅ |
| Skema & seed DB | `prisma/schema.prisma`, `prisma/seed.ts` | ✅ |
| Landing page publik | `src/components/landing/*`, `src/app/page.tsx` | ✅ |
| Pembayaran (mock) | `src/modules/payment/xendit.service.ts` | 🟡 Mock |
| WhatsApp AI (mock) | `src/modules/wa-agent/*` | 🟡 Mock |
| Analytics & export CSV | `src/modules/analytics/*` | 🟡 CSV only |
| HRIS | `src/modules/hr/*` | 🟡 Read-only |

---

*Dokumen ini menggantikan PRD v1.0.0 sebagai acuan pengembangan. Perubahan angka Pricelist hanya boleh lewat instruksi eksplisit.*
