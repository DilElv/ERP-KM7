/**
 * Definisi navigasi dashboard admin.
 *
 * Dipisah dari `page.tsx` agar sidebar bisa diuji/diubah tanpa menyentuh
 * 3.000+ baris logika dashboard. Grup mengikuti struktur operasional KM7:
 * Operasional, Keuangan, SDM, Konten, dan Sistem.
 */

export type AdminTab =
  | 'DASHBOARD'
  | 'CALENDAR'
  | 'FINANCE'
  | 'HRIS'
  | 'PAYROLL'
  | 'LANDING_CMS'
  | 'WA_SIMULATOR'
  | 'AI'
  | 'REVIEWS'
  | 'AUDIT';

export type AdminNavGroup = 'OPERASIONAL' | 'KEUANGAN' | 'SDM' | 'KONTEN' | 'SISTEM';

export interface AdminNavItem {
  id: AdminTab;
  label: string;
  icon: string;
  group: AdminNavGroup;
  /** Keterangan singkat untuk tooltip saat sidebar diciutkan. */
  description: string;
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  'OPERASIONAL',
  'KEUANGAN',
  'SDM',
  'KONTEN',
  'SISTEM',
];

export const ADMIN_NAV: AdminNavItem[] = [
  {
    id: 'DASHBOARD',
    label: 'Dashboard',
    icon: 'dashboard',
    group: 'OPERASIONAL',
    description: 'Ringkasan operasional dan KPI hari ini',
  },
  {
    id: 'CALENDAR',
    label: 'Jadwal Lapangan',
    icon: 'calendar_month',
    group: 'OPERASIONAL',
    description: 'Kalender slot, booking manual, dan blokir jadwal',
  },
  {
    id: 'FINANCE',
    label: 'Keuangan',
    icon: 'query_stats',
    group: 'KEUANGAN',
    description: 'Kas Lapangan & Kas Parkir, transfer, dan tutup buku',
  },
  {
    id: 'PAYROLL',
    label: 'Penggajian',
    icon: 'payments',
    group: 'KEUANGAN',
    description: 'Gaji pokok, potongan, dan slip gaji karyawan',
  },
  {
    id: 'HRIS',
    label: 'Karyawan & Shift',
    icon: 'badge',
    group: 'SDM',
    description: 'Data karyawan, jadwal shift, dan absensi',
  },
  {
    id: 'LANDING_CMS',
    label: 'CMS Landing',
    icon: 'palette',
    group: 'KONTEN',
    description: 'Kelola konten company profile dan media',
  },
  {
    id: 'REVIEWS',
    label: 'Ulasan',
    icon: 'reviews',
    group: 'KONTEN',
    description: 'Moderasi ulasan pelanggan',
  },
  {
    id: 'WA_SIMULATOR',
    label: 'WhatsApp',
    icon: 'smart_toy',
    group: 'SISTEM',
    description: 'Status bot, QR gateway, dan simulasi pesan',
  },
  {
    id: 'AI',
    label: 'AI & Kuota',
    icon: 'key',
    group: 'SISTEM',
    description: 'Pool API key, kuota, dan pemakaian token',
  },
  {
    id: 'AUDIT',
    label: 'Audit Log',
    icon: 'history',
    group: 'SISTEM',
    description: 'Jejak aktivitas admin dan sistem',
  },
];

export const adminTabMeta = (tab: AdminTab): AdminNavItem =>
  ADMIN_NAV.find((item) => item.id === tab) ?? ADMIN_NAV[0];
