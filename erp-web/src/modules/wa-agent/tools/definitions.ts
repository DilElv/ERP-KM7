import { tool } from 'ai';
import { z } from 'zod';
import { bookingDetailUrl, bookingService } from '../../booking/booking.service';
import { createExternalRevenue } from '@/lib/repo/finance.repo';
import { Prisma } from '@prisma/client';
import { todayISO } from '@/lib/date';
import { getBookingByCode } from '@/lib/repo/booking.repo';
import { syncPendingSheets } from '../../automation/sheets-sync.service';
import { isFinanceReporter, normalizePhone } from '../finance-auth';
import { pricingService } from '../../pricing/pricing';
import { formatDateID } from '../date-parse';

const pad = (h: number) => String(h).padStart(2, '0');

/**
 * Tool 1: Cek Ketersediaan Slot Lapangan Real-time
 */
export const cekSlotLapanganTool = tool({
  description: 'Mengecek ketersediaan slot jam kosong pada Lapangan A atau Lapangan B untuk tanggal tertentu.',
  parameters: z.object({
    lapangan: z.enum(['A', 'B']).describe('Pilihan lapangan: A atau B'),
    tanggal: z.string().describe('Format tanggal YYYY-MM-DD, contoh: 2026-10-14'),
  }),
  execute: async ({ lapangan, tanggal }) => {
    const slots = await bookingService.getAvailability(lapangan, tanggal);
    const availableSlots = slots
      .filter((s) => s.status === 'AVAILABLE')
      .map((s) => `${s.timeSlot} (Jam ${s.hour})`);
    const priceBands = Array.from(new Set(slots.map((s) => pricingService.ratePer2Hours(tanggal, s.hour))))
      .filter((rate) => rate > 0)
      .map((rate) => `Rp ${rate.toLocaleString('id-ID')}`);

    return {
      lapangan,
      tanggal,
      tanggal_label: formatDateID(tanggal),
      slot_kosong: availableSlots,
      total_slot_kosong: availableSlots.length,
      harga_per_2_jam: priceBands,
      pesan: `Ditemukan ${availableSlots.length} slot kosong untuk Lapangan ${lapangan} pada ${formatDateID(tanggal)}.`,
    };
  },
});

/**
 * Tool 1b: Cek Tarif Resmi KM7 (Rate Card per 2 jam)
 */
export const cekTarifLapanganTool = tool({
  description:
    'Mengecek tarif resmi KM7 (Rate Card per 2 jam) untuk tanggal tertentu. Gunakan sebelum menjawab pertanyaan harga.',
  parameters: z.object({
    tanggal: z.string().describe('Format tanggal YYYY-MM-DD hasil resolusi tanggal hari ini'),
    jam_mulai: z.number().min(0).max(23).optional().describe('Jam mulai, jika pelanggan menyebut jam'),
  }),
  execute: async ({ tanggal, jam_mulai }) => {
    const dayType = pricingService.getDayType(tanggal);
    const bands =
      dayType === 'WEEKEND_HOLIDAY'
        ? [
            { label: '06.00–10.00', hour: 8 },
            { label: '10.00–16.00', hour: 12 },
            { label: '16.00–22.00', hour: 18 },
            { label: '22.00–24.00', hour: 23 },
          ]
        : [
            { label: '06.00–16.00', hour: 8 },
            { label: '16.00–22.00', hour: 18 },
            { label: '22.00–24.00', hour: 23 },
          ];

    const tarif = bands.map((band) => ({
      rentang_jam: band.label,
      harga_per_2_jam: pricingService.ratePer2Hours(tanggal, band.hour),
      harga_per_jam: pricingService.hourlyRate(tanggal, band.hour),
    }));

    const spesifik =
      jam_mulai !== undefined
        ? {
            jam: jam_mulai,
            harga_per_2_jam: pricingService.ratePer2Hours(tanggal, jam_mulai),
            harga_per_jam: pricingService.hourlyRate(tanggal, jam_mulai),
          }
        : null;

    return {
      tanggal,
      tanggal_label: formatDateID(tanggal),
      tipe_hari: dayType,
      tarif_per_2_jam: tarif,
      tarif_pada_jam_yang_ditanya: spesifik,
      catatan: 'Rate Card resmi KM7; booking per jam dihitung pro-rata dari tarif 2 jam.',
    };
  },
});

/**
 * Tool 2: Buat Booking Baru & Tautan Unggah Bukti Pembayaran
 */
export const buatBookingLapanganTool = tool({
  description: 'Membuat reservasi booking baru untuk pelanggan dan memberi tautan halaman unggah bukti DP/transfer.',
  parameters: z.object({
    lapangan: z.enum(['A', 'B']),
    tanggal: z.string().describe('Format tanggal YYYY-MM-DD'),
    jam_mulai: z.number().min(7).max(22).describe('Jam mulai main, contoh: 19'),
    jam_selesai: z.number().min(8).max(23).describe('Jam selesai main, contoh: 20'),
    nama_pelanggan: z.string().describe('Nama lengkap pelanggan'),
    nomor_hp: z.string().describe('Nomor WhatsApp pelanggan'),
  }),
  execute: async ({ lapangan, tanggal, jam_mulai, jam_selesai, nama_pelanggan, nomor_hp }) => {
    const res = await bookingService.createBooking({
      fieldName: lapangan,
      bookingDate: tanggal,
      startHour: jam_mulai,
      endHour: jam_selesai,
      customerName: nama_pelanggan,
      customerPhone: nomor_hp,
      bookingSource: 'WHATSAPP',
    });

    return {
      status_sukses: res.success,
      kode_booking: res.bookingCode,
      total_biaya: res.totalAmount,
      url_booking: res.bookingCode ? bookingDetailUrl(res.bookingCode, nomor_hp) : undefined,
      keterangan: res.message,
    };
  },
});

/**
 * Tool 3: Lapor Pendapatan Parkir Offline dari Staf
 *
 * Nomor pengirim TIDAK diambil dari parameter LLM (bisa dipalsukan), tetapi
 * diikat dari sesi WhatsApp pemanggil lewat factory ini. Hanya nomor yang
 * terdaftar (staff seed + `WA_FINANCE_PHONES`) yang boleh mencatat setoran.
 */
export function createLaporPendapatanParkirTool(fromPhone: string) {
  return tool({
    description:
      'Mencatat pendapatan parkir offline. Wajib pastikan shift PAGI (06:00-14:00) atau MALAM (14:00-23:59); bila belum jelas, tanyakan dulu. Per shift dan tanggal hanya satu laporan.',
    parameters: z.object({
      nominal: z.number().positive().describe('Jumlah uang tunai pendapatan parkir, contoh: 150000'),
      deskripsi: z.string().describe('Keterangan shift atau waktu, contoh: "Parkir Shift Pagi"'),
      shift: z.enum(['PAGI', 'MALAM']).describe('Shift parkir: PAGI 06:00-14:00 atau MALAM 14:00-23:59 WIB'),
    }),
    execute: async ({ nominal, deskripsi, shift }) => {
      const cleanPhone = normalizePhone(fromPhone);

      if (!(await isFinanceReporter(cleanPhone))) {
        return {
          sukses: false,
          pesan: `Akses ditolak. Nomor ${cleanPhone} tidak terdaftar sebagai staf keuangan KM7 Minisoccer.`,
        };
      }

      const tanggal = todayISO();
      const reportKey = `PARKING:${tanggal}:${shift}`;
      let record;
      try {
        record = await createExternalRevenue({
        kategori: 'PARKING',
        deskripsi: `Parkir ${shift} · ${deskripsi}`,
        nominal: Math.round(nominal),
        tanggal,
        reportKey,
        sumber: 'WHATSAPP_AI',
        metode: 'TUNAI',
        status: 'VERIFIED',
        reportedByPhone: cleanPhone,
      });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          return { sukses: false, duplikat: true, pesan: `Laporan pendapatan parkir shift ${shift.toLowerCase()} tanggal ${tanggal} sudah dimasukkan. Laporan hanya dapat dikirim satu kali.` };
        }
        throw error;
      }

      // Sinkronisasi n8n (tidak menggagalkan pencatatan bila webhook mati).
      const sync = await syncPendingSheets(100);

      return {
        sukses: true,
        transaksi_id: record.id,
        kategori: 'PARKING',
        nominal: record.nominal,
        deskripsi: record.deskripsi,
        waktu_catat: new Date().toISOString(),
        sinkronisasi: sync.mode,
        pesan: `Berhasil mencatat pendapatan parkir sebesar Rp ${record.nominal.toLocaleString(
          'id-ID'
        )} (${record.deskripsi}) ke dashboard ERP.`,
      };
    },
  });
}

/**
 * Tool 4: Cek Status Pesanan / Booking (data nyata dari database)
 */
export const cekStatusPesananTool = tool({
  description: 'Mengecek status pembayaran dan konfirmasi booking berdasarkan kode booking.',
  parameters: z.object({
    kode_booking: z.string().describe('Kode booking yang diawali dengan KM7-'),
  }),
  execute: async ({ kode_booking }) => {
    const booking = await getBookingByCode(kode_booking.trim().toUpperCase());

    if (!booking) {
      return {
        ditemukan: false,
        pesan: `Kode booking ${kode_booking} tidak ditemukan. Mohon periksa kembali kode dari pesan konfirmasi.`,
      };
    }

    const payment = booking.payment;
    const lunas = payment?.status === 'PAID';

    return {
      ditemukan: true,
      kode_booking: booking.bookingCode,
      status_booking: booking.status,
      status_pembayaran: payment?.status ?? 'BELUM ADA',
      lapangan: booking.field.name,
      tanggal: booking.bookingDate.toISOString().slice(0, 10),
      jam: `${pad(booking.startHour)}:00 - ${pad(booking.endHour)}:00 WIB`,
      total: booking.totalAmount,
      pesan: lunas
        ? 'Pembayaran sudah diterima. Tunjukkan pesan ini saat datang.'
        : booking.status === 'CANCELLED'
          ? 'Booking ini sudah dibatalkan.'
          : 'Pembayaran belum diterima. Selesaikan sebelum batas waktu hold.',
    };
  },
});
