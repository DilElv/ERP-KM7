/**
 * Konten & aset landing page KM7 Minisoccer Arena.
 *
 * Satu sumber untuk seluruh teks/gambar landing. Harga TIDAK ditulis ulang di
 * sini — Rate Card diturunkan langsung dari `@/modules/pricing/pricing` agar
 * selalu sinkron dengan mesin harga (PRD Rule #1).
 */

import { PRICING_RULES } from '@/modules/pricing/pricing';
import type { DayType } from '@/lib/types';

const unsplash = (id: string, w = 1200) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

/* ------------------------------------------------------------------ */
/* Identitas arena                                                     */
/* ------------------------------------------------------------------ */

export const BRAND = {
  short: 'KM7',
  name: 'KM7 Minisoccer',
  arena: 'Minisoccer Arena',
  company: 'PT Manasya Anugerah Sejahtera',
  phoneDisplay: '0877-8001-9997',
  phoneRaw: '6287780019997',
  email: '',
  instagram: 'https://instagram.com/km7minisoccer',
  address:
    'Jl. Raya Serpong KM.7 No.28, Pondok Jagung, Serpong Utara, Tangerang Selatan, Banten 15326',
  mapsEmbed:
    'https://www.google.com/maps?q=KM7%20Minisoccer%20Pondok%20Jagung%20Tangerang%20Selatan&output=embed',
};

/** Link WhatsApp dengan pesan prasetel. */
export const waLink = (text: string) =>
  `https://wa.me/${BRAND.phoneRaw}?text=${encodeURIComponent(text)}`;

export const CONTACT_WA = waLink(
  'Halo Admin KM7 Minisoccer, saya ingin tanya ketersediaan slot lapangan.'
);

/* ------------------------------------------------------------------ */
/* Navigasi                                                            */
/* ------------------------------------------------------------------ */

/**
 * Menu utama company profile.
 *
 * Setiap entri SEKARANG menunjuk ke halaman sendiri (bukan anchor `#`),
 * supaya konten tidak menumpuk di satu halaman panjang.
 */
export const NAV_LINKS = [
  { label: 'Tentang Kami', href: '/tentang', icon: 'info' },
  { label: 'Fasilitas & Lapangan', href: '/fasilitas', icon: 'stadium' },
  { label: 'Paket & Jadwal', href: '/jadwal-tarif', icon: 'event_available' },
  { label: 'Review Komunitas', href: '/ulasan', icon: 'reviews' },
  { label: 'Lokasi', href: '/lokasi', icon: 'location_on' },
];

/** Info header di tiap halaman profil perusahaan (judul, eyebrow, subjudul). */
export interface PageMeta {
  icon: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  /** Ringkasan singkat untuk kartu navigasi di beranda. */
  summary: string;
}

export const PAGE_HEADERS: Record<string, PageMeta> = {
  '/tentang': {
    icon: 'info',
    eyebrow: 'Tentang Kami',
    title: 'Arena Minisoccer yang Dikelola Profesional',
    subtitle:
      'Dikelola oleh PT Manasya Anugerah Sejahtera, KM7 Minisoccer Arena hadir di Pondok Jagung untuk komunitas sepak bola Serpong dan sekitarnya — rumput sintetis berkualitas, pencahayaan standar stadion, dan fasilitas pemain yang lengkap.',
    summary: 'Profil pengelola, standar lapangan, dan komitmen kami.',
  },
  '/fasilitas': {
    icon: 'stadium',
    eyebrow: 'Fasilitas & Lapangan',
    title: 'Dua Lapangan, Fasilitas Lengkap',
    subtitle:
      'Lapangan A berukuran 25×15m dan Lapangan B 20×13m, dilengkapi ruang ganti, shower, musholla, area parkir luas, serta fasilitas pendukung lainnya untuk kenyamanan pemain maupun penonton.',
    summary: 'Spesifikasi Lapangan A & B plus fasilitas penunjang.',
  },
  '/jadwal-tarif': {
    icon: 'event_available',
    eyebrow: 'Paket & Jadwal',
    title: 'Tarif Transparan & Jadwal Lapangan',
    subtitle:
      'Semua tarif di halaman ini dihitung per 2 jam sesuai Rate Card resmi KM7. Pilih lapangan, tanggal, jam, dan durasi untuk melanjutkan ke proses booking dengan estimasi biaya yang jelas.',
    summary: 'Rate Card resmi, jam operasional, dan form booking.',
  },
  '/ulasan': {
    icon: 'reviews',
    eyebrow: 'Review Komunitas',
    title: 'Ulasan Komunitas KM7 Minisoccer',
    subtitle:
      'Ulasan pelanggan dikelola langsung oleh admin KM7 dan ditampilkan di halaman ini. Sampaikan pengalaman bermain Anda melalui kanal WhatsApp resmi.',
    summary: 'Ulasan komunitas dan fakta arena.',
  },
  '/lokasi': {
    icon: 'location_on',
    eyebrow: 'Lokasi & Kontak',
    title: 'Mudah Dijangkau dari Serpong & BSD',
    subtitle:
      'Terletak di Jl. Raya Serpong KM.7 No.28, Pondok Jagung, Serpong Utara, Tangerang Selatan. Hubungi kami lewat WhatsApp untuk pertanyaan cepat atau reservasi mendadak.',
    summary: 'Peta, alamat lengkap, dan kontak WhatsApp.',
  },
};

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */

export const HERO = {
  badge: 'Standar Rumput Pro & Lampu Stadion 800 Lux',
  titleLead: 'Arena Minisoccer',
  titleHighlight: 'Kelas Premium',
  titleTail: 'di Pondok Jagung',
  description:
    'Dikelola oleh PT Manasya Anugerah Sejahtera, menghadirkan pengalaman main bola lebih nyaman dengan rumput sintetis berkualitas, pencahayaan malam optimal, dan fasilitas pendukung yang representatif.',
  image: unsplash('1459865264687-595d652de67e', 1200),
};

/* ------------------------------------------------------------------ */
/* Tentang Kami                                                        */
/* ------------------------------------------------------------------ */

export const ABOUT_CARDS = [
  {
    icon: 'sports_soccer',
    tone: 'primary' as const,
    title: 'Kualitas Rumput Sintetis',
    text: 'Rumput sintetis terbaik yang tebal dengan infill merata, menjaga pantulan dan laju bola tetap optimal sekaligus mereduksi cedera.',
  },
  {
    icon: 'shower',
    tone: 'secondary' as const,
    title: 'Fasilitas Pemain Lengkap',
    text: 'Locker room, ruang ganti sejuk, shower, musholla bersih, scoreboard digital, bench pemain, dan area parkir memadai untuk komunitas.',
  },
  {
    icon: 'flare',
    tone: 'tertiary' as const,
    title: 'Pencahayaan Stadion 800 Lux',
    text: 'Sistem lampu LED high-mast 800 lux memastikan visibilitas sempurna untuk pertandingan malam, setara standar lapangan profesional.',
  },
];

/* ------------------------------------------------------------------ */
/* Fasilitas & Lapangan                                                */
/* ------------------------------------------------------------------ */

export const FIELD_CARDS = [
  {
    label: 'Lapangan A',
    tone: 'secondary' as const,
    image: unsplash('1529900748604-07564a03e7a6', 1000),
    name: 'Lapangan Utama — 25×15m',
    tags: [
      { icon: 'grass', text: 'Rumput FIFA Quality' },
      { icon: 'lightbulb', text: 'LED 800 Lux' },
      { icon: 'fence', text: 'Jaring Pengaman Full' },
    ],
    text: 'Lapangan utama berukuran standar minisoccer 7v7, cocok untuk pertandingan komunitas, sparing antar-tim, maupun turnamen lokal.',
  },
  {
    label: 'Lapangan B',
    tone: 'primary' as const,
    image: unsplash('1518604666860-9ed391f76460', 1000),
    name: 'Lapangan Serbaguna — 20×13m',
    tags: [
      { icon: 'grass', text: 'Rumput Premium' },
      { icon: 'lightbulb', text: 'LED 600 Lux' },
      { icon: 'groups', text: '5v5 / 6v6' },
    ],
    text: 'Ukuran fleksibel untuk latihan tim kecil, futsal outdoor, atau kegiatan fun match. Tersedia juga untuk penyewaan event privat.',
  },
];

export const SUPPORT_FACILITIES = [
  { icon: 'local_parking', tone: 'primary' as const, title: 'Parkir Luas', text: 'Motor & Mobil' },
  { icon: 'mosque', tone: 'secondary' as const, title: 'Musholla', text: 'Bersih & Nyaman' },
  { icon: 'shower', tone: 'tertiary' as const, title: 'Ruang Ganti', text: 'Shower & Loker' },
  { icon: 'wifi', tone: 'primary' as const, title: 'Free Wi-Fi', text: 'High-Speed' },
];

/* ------------------------------------------------------------------ */
/* Jam operasional                                                     */
/* ------------------------------------------------------------------ */

export const OPERATING_HOURS = [
  { label: 'Senin – Jumat', value: '06:00 – 24:00 WIB' },
  { label: 'Sabtu – Minggu', value: '06:00 – 24:00 WIB' },
  { label: 'Hari Libur Nasional', value: '06:00 – 24:00 WIB' },
  { label: 'Event / Turnamen', value: 'By appointment' },
];

/* ------------------------------------------------------------------ */
/* KM7 Rate Card (diturunkan dari pricing.ts)                          */
/* ------------------------------------------------------------------ */

const rulePrice = (dayType: DayType, startHour: number) =>
  PRICING_RULES.find((r) => r.dayType === dayType && r.startHour === startHour)?.pricePer2Hours ?? 0;

export interface RateRow {
  label: string;
  sub?: string;
  price: number;
}

export interface RateBand {
  band: string;
  time: string;
  popular: boolean;
  rows: RateRow[];
}

/** Semua harga di sini PER 2 JAM (sesuai PRD §3). */
export const RATE_CARD: RateBand[] = [
  {
    band: 'Regular Day',
    time: '06:00 - 16:00',
    popular: false,
    rows: [
      { label: 'Senin', price: rulePrice('MONDAY', 6) },
      { label: 'Selasa - Jumat', price: rulePrice('WEEKDAY', 6) },
      { label: 'Sabtu - Minggu & Libur', sub: '06:00 - 10:00', price: rulePrice('WEEKEND_HOLIDAY', 6) },
      { label: 'Sabtu - Minggu & Libur', sub: '10:00 - 16:00', price: rulePrice('WEEKEND_HOLIDAY', 10) },
    ],
  },
  {
    band: 'Prime Time',
    time: '16:00 - 22:00',
    popular: true,
    rows: [
      { label: 'Senin', price: rulePrice('MONDAY', 16) },
      { label: 'Selasa - Jumat', price: rulePrice('WEEKDAY', 16) },
      { label: 'Sabtu - Minggu & Libur', price: rulePrice('WEEKEND_HOLIDAY', 16) },
    ],
  },
  {
    band: 'Late Night',
    time: '22:00 - 24:00',
    popular: false,
    rows: [
      { label: 'Senin', price: rulePrice('MONDAY', 22) },
      { label: 'Selasa - Jumat', price: rulePrice('WEEKDAY', 22) },
      { label: 'Sabtu - Minggu & Libur', price: rulePrice('WEEKEND_HOLIDAY', 22) },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Review komunitas                                                    */
/* ------------------------------------------------------------------ */

/*
 * PRD v2 §4 & §11: rating/jumlah ulasan/testimoni TIDAK boleh berupa angka
 * atau cerita contoh. Bagian review di situs kini hanya menampilkan fakta
 * arena + status "belum ada ulasan terverifikasi" sampai admin mengelola
 * ulasan asli lewat CMS. Jangan menambahkan testimoni fiktif di sini.
 */

/* ------------------------------------------------------------------ */
/* Konten section beranda (redesign v2)                                */
/* ------------------------------------------------------------------ */
/*
 * Semua angka di bawah adalah FAKTA dari data yang sudah ada
 * (FIELDS, OPERATING_HOURS, RATE_CARD, ABOUT_CARDS) — bukan statistik
 * karangan. Jangan menambahkan rating/jumlah ulasan fiktif di sini.
 */

/** Fakta ringkas di bawah hero. */
export const HERO_FACTS = [
  { icon: 'stadium', label: '2 Lapangan', sub: 'A 25×15m · B 20×13m' },
  { icon: 'schedule', label: '06:00 – 24:00', sub: 'Buka setiap hari' },
  { icon: 'grass', label: 'Rumput FIFA Quality', sub: 'Lampu LED 800 Lux' },
];

/** Sorotan fasilitas di beranda. */
export const HOME_FACILITY_HIGHLIGHTS = [
  {
    icon: 'grass',
    title: 'Rumput FIFA Quality',
    text: 'Infill merata, pantulan bola konsisten, dan lebih aman untuk sendi pemain.',
  },
  {
    icon: 'lightbulb',
    title: 'Lampu LED 800 Lux',
    text: 'Pencahayaan tinggi dan merata untuk pertandingan malam.',
  },
  {
    icon: 'shower',
    title: 'Loker & Shower',
    text: 'Ruang ganti sejuk, shower bersih, dan musholla untuk pemain.',
  },
  {
    icon: 'local_parking',
    title: 'Parkir Luas',
    text: 'Area parkir motor dan mobil yang memadai untuk tim dan penonton.',
  },
];

/** Layanan unggulan (4 kartu). */
export const SERVICES = [
  {
    icon: 'event_available',
    title: 'Booking Lapangan',
    text: 'Cek slot real-time dan pesan Lapangan A atau B dalam satu alur.',
  },
  {
    icon: 'payments',
    title: 'Pembayaran Online',
    text: 'Selesaikan pembayaran lewat halaman invoice setelah booking dibuat.',
  },
  {
    icon: 'emoji_events',
    title: 'Jadwal & Turnamen',
    text: 'Slot fleksibel untuk sparing, liga komunitas, dan event privat.',
  },
  {
    icon: 'shower',
    title: 'Loker & Shower',
    text: 'Fasilitas pemain lengkap sebelum dan sesudah bertanding.',
  },
];

/** Langkah booking (4 langkah). */
export const BOOKING_STEPS = [
  { title: 'Pilih Slot', text: 'Tentukan lapangan, tanggal, jam, dan durasi.' },
  { title: 'Isi Data', text: 'Cukup nama/tim dan nomor WhatsApp aktif.' },
  { title: 'Pembayaran', text: 'Selesaikan pembayaran lewat halaman invoice.' },
  { title: 'Datang & Main', text: 'Tunjukkan kode booking ke petugas saat tiba.' },
];

/** Poin keunggulan (semua berasal dari ABOUT_CARDS & Facilities). */
export const ADVANTAGES = [
  'Rumput sintetis premium dengan perawatan rutin',
  'Pencahayaan stadion untuk pertandingan malam',
  'Ruang ganti, shower, musholla, dan parkir luas',
  'Tarif transparan per 2 jam tanpa biaya tersembunyi',
];

/** Fakta arena untuk panel keunggulan — bukan statistik karangan. */
export const ADVANTAGE_FACTS = [
  { value: '2', label: 'Lapangan', sub: 'A & B' },
  { value: '18', label: 'Jam operasional', sub: 'per hari' },
  { value: '800', label: 'Lux', sub: 'lampu LED' },
];

/** Galeri & aktivitas (memakai aset yang sudah ada). */
export const GALLERY = [
  { image: FIELD_CARDS[0].image, title: 'Lapangan A', sub: '25×15m · 7v7' },
  { image: FIELD_CARDS[1].image, title: 'Lapangan B', sub: '20×13m · 5v5' },
  { image: HERO.image, title: 'Suasana Malam', sub: 'Lampu stadion' },
];

/** FAQ — jawaban diambil dari aturan sistem yang berjalan. */
export const FAQS = [
  {
    q: 'Jam berapa KM7 Minisoccer buka?',
    a: 'Kami buka setiap hari pukul 06:00 sampai 24:00 WIB, termasuk Sabtu, Minggu, dan hari libur nasional.',
  },
  {
    q: 'Bagaimana cara memesan lapangan?',
    a: 'Buka halaman Paket & Jadwal, tentukan lapangan, tanggal, jam, dan durasi, lalu isi nama/tim dan nomor WhatsApp. Sistem akan membuat kode booking dan mengarahkan Anda ke pembayaran.',
  },
  {
    q: 'Apakah bisa booking per jam?',
    a: 'Bisa. Rate Card ditetapkan per 2 jam, dan booking per jam dihitung pro-rata dari tarif 2 jam tersebut.',
  },
  {
    q: 'Berapa tarif sewanya?',
    a: 'Tarif mengikuti Rate Card resmi per 2 jam yang tertera di halaman Paket & Jadwal. Harga berbeda menurut hari dan jam (Regular Day, Prime Time, Late Night).',
  },
  {
    q: 'Fasilitas apa saja yang tersedia?',
    a: 'Dua lapangan (A 25×15m dan B 20×13m), rumput sintetis premium, lampu LED, ruang ganti, shower, musholla, area parkir, dan bench pemain.',
  },
  {
    q: 'Di mana lokasi KM7 Minisoccer?',
    a: 'Jl. Raya Serpong KM.7 No.28, Pondok Jagung, Serpong Utara, Tangerang Selatan, Banten 15326 - mudah dijangkau dari BSD, Alam Sutera, dan Gading Serpong.',
  },
];
