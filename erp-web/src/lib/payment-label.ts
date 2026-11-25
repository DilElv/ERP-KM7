/**
 * Label pembayaran yang dipakai konsisten di ledger, notifikasi WhatsApp,
 * dan laporan kas lapangan. DP dan pelunasan harus selalu dibedakan agar
 * petugas tidak salah membaca tahap pembayaran.
 */

export function paymentStageLabel(stage: string | null | undefined): 'DP' | 'Pelunasan' {
  const normalized = String(stage ?? '').trim().toUpperCase();
  return normalized === 'SETTLEMENT' || normalized === 'PELUNASAN' ? 'Pelunasan' : 'DP';
}

export function paymentMethodLabel(method: string | null | undefined): string {
  switch (String(method ?? '').trim().toUpperCase()) {
    case 'TRANSFER':
      return 'Transfer';
    case 'TUNAI':
    case 'CASH':
      return 'Tunai';
    case 'QRIS_MANUAL':
      return 'QRIS manual';
    case 'LAINNYA':
      return 'Lainnya';
    case 'REVERSAL':
      return 'Reversal';
    default:
      return String(method ?? '').trim() || 'Tunai';
  }
}

/** Baris ringkas, mis. "DP Tim Garuda · Tunai". */
export function paymentSummary(stage: string | null | undefined, method: string | null | undefined, team?: string | null): string {
  const parts: string[] = [paymentStageLabel(stage)];
  if (team?.trim()) parts.push(`Tim ${team.trim()}`);
  parts.push(paymentMethodLabel(method));
  return parts.join(' · ');
}
