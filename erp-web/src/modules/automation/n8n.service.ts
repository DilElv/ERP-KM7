/**
 * Layanan Webhook Otomasi n8n & Sinkronisasi Google Sheets.
 *
 * Setiap event dikirim ke webhook n8n dengan:
 *   - **timeout** 8 detik (tidak menggantungkan request aplikasi),
 *   - **retry** 3x dengan jeda bertingkat,
 *   - **catatan hasil** ke tabel `integration_logs` (bisa dilihat admin).
 *
 * Bila URL webhook belum diisi, event dianggap MODE MOCK: data tetap tersimpan
 * di database, hanya tidak dikirim ke n8n. Fungsi ini TIDAK pernah melempar
 * error ke pemanggil — kegagalan sinkronisasi tidak boleh membatalkan transaksi.
 */

import { prisma } from '@/lib/prisma';
import { isSheetsSyncEnabled } from '@/lib/system-settings';

export interface BookingPaidPayload {
  bookingCode: string;
  fieldName: string;
  bookingDate: string;
  startHour: number;
  endHour: number;
  customerName: string;
  customerPhone: string;
  paymentMethod: string;
  totalAmount: number;
  paidAt: string;
}

export interface ExternalRevenuePayload {
  transactionId: string;
  type: 'PARKING' | 'OTHERS';
  amount: number;
  description: string;
  reportedByPhone: string;
  reportedAt: string;
  /** ID buku kas tujuan (KAS_PARKIR / KAS_LAPANGAN). */
  ledgerId?: string;
  cashLedger?: string;
  /** Tab spreadsheet tujuan. */
  sheetTab?: string;
}

export type N8nEvent = 'BOOKING_PAID' | 'EXTERNAL_REVENUE_RECORDED';

export interface DispatchResult {
  ok: boolean;
  event: N8nEvent;
  /** `MOCK` = webhook belum dikonfigurasi; `SENT` = benar-benar dikirim. */
  mode: 'MOCK' | 'SENT';
  attempts: number;
  httpStatus?: number;
  durationMs: number;
  message: string;
}

const TIMEOUT_MS = 8_000;
const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [500, 1_500];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function webhookUrlFor(event: N8nEvent): string | undefined {
  const url =
    event === 'BOOKING_PAID'
      ? process.env.N8N_WEBHOOK_BOOKING_PAID
      : process.env.N8N_WEBHOOK_EXTERNAL_REVENUE;
  return url?.trim() ? url.trim() : undefined;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'url-tidak-valid';
  }
}

export class N8nAutomationService {
  /** Apakah webhook untuk event ini sudah dikonfigurasi. */
  isConfigured(event: N8nEvent): boolean {
    return Boolean(webhookUrlFor(event));
  }

  /**
   * Kirim satu event ke n8n, lalu catat hasilnya.
   * Tidak pernah melempar error.
   */
  async dispatch(
    event: N8nEvent,
    payload: BookingPaidPayload | ExternalRevenuePayload
  ): Promise<DispatchResult> {
    const url = webhookUrlFor(event);
    const started = Date.now();

    // Sakelar Admin: saat mati, tidak ada data yang dikirim ke n8n/Sheets.
    if (!(await isSheetsSyncEnabled())) {
      return {
        ok: true,
        event,
        mode: 'MOCK',
        attempts: 0,
        durationMs: 0,
        message:
          'Sinkronisasi Google Sheets sedang dinonaktifkan Admin. Data tetap tersimpan di database.',
      };
    }

    // --- Mode mock: webhook belum diisi ---
    if (!url) {
      const result: DispatchResult = {
        ok: true,
        event,
        mode: 'MOCK',
        attempts: 0,
        durationMs: 0,
        message:
          'Webhook n8n belum dikonfigurasi — data tersimpan di database, sinkronisasi dilewati (mode mock).',
      };
      await this.record(event, undefined, result, payload);
      return result;
    }

    let lastStatus: number | undefined;
    let lastMessage = 'Tidak ada percobaan yang dijalankan.';

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event, data: payload, timestamp: new Date().toISOString() }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });

        lastStatus = res.status;

        if (res.ok) {
          const result: DispatchResult = {
            ok: true,
            event,
            mode: 'SENT',
            attempts: attempt,
            httpStatus: res.status,
            durationMs: Date.now() - started,
            message: `Terkirim ke n8n (HTTP ${res.status}) pada percobaan ke-${attempt}.`,
          };
          await this.record(event, url, result, payload);
          return result;
        }

        lastMessage = `n8n menolak (HTTP ${res.status}).`;
      } catch (err: any) {
        lastMessage =
          err?.name === 'TimeoutError' || err?.name === 'AbortError'
            ? `Timeout setelah ${TIMEOUT_MS} ms.`
            : `Gagal menghubungi n8n: ${err.message}`;
      }

      if (attempt < MAX_ATTEMPTS) await sleep(BACKOFF_MS[attempt - 1] ?? 1_500);
    }

    const result: DispatchResult = {
      ok: false,
      event,
      mode: 'SENT',
      attempts: MAX_ATTEMPTS,
      httpStatus: lastStatus,
      durationMs: Date.now() - started,
      message: `${lastMessage} (gagal setelah ${MAX_ATTEMPTS} percobaan)`,
    };
    await this.record(event, url, result, payload);
    return result;
  }

  /** Simpan catatan percobaan sinkronisasi (kegagalan mencatat tidak mengganggu alur). */
  private async record(
    event: N8nEvent,
    url: string | undefined,
    result: DispatchResult,
    payload: BookingPaidPayload | ExternalRevenuePayload
  ): Promise<void> {
    try {
      await prisma.integrationLog.create({
        data: {
          provider: 'n8n',
          event,
          targetHost: url ? hostOf(url) : null,
          ok: result.ok,
          httpStatus: result.httpStatus ?? null,
          attempts: result.attempts,
          durationMs: result.durationMs,
          message: result.message,
          payload: JSON.parse(JSON.stringify(payload)),
        },
      });
    } catch (err: any) {
      console.error('[n8n Automation] Gagal mencatat log integrasi:', err.message);
    }
  }

  /* ---------------- API lama (dipertahankan agar pemanggil tetap jalan) --- */

  async notifyBookingPaid(
    payload: BookingPaidPayload
  ): Promise<{ success: boolean; status: string; mode: 'MOCK' | 'SENT' }> {
    const r = await this.dispatch('BOOKING_PAID', payload);
    return { success: r.ok, status: r.message, mode: r.mode };
  }

  async notifyExternalRevenue(
    payload: ExternalRevenuePayload
  ): Promise<{ success: boolean; status: string; mode: 'MOCK' | 'SENT' }> {
    const r = await this.dispatch('EXTERNAL_REVENUE_RECORDED', payload);
    return { success: r.ok, status: r.message, mode: r.mode };
  }
}

export const n8nAutomationService = new N8nAutomationService();
