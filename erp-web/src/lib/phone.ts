/**
 * Utilitas nomor telepon Indonesia.
 *
 * File ini SENGAJA murni (tanpa `node:crypto`, tanpa Prisma) supaya bisa
 * dipakai di server (API route / service) maupun di komponen klien
 * (form booking) tanpa melarikan dependensi Node ke browser.
 */

/** Normalisasi nomor Indonesia ke format 62xxxxxxxxxx (tanpa tanda baca). */
export function normalizePhone(input: string): string {
  let digits = String(input || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('8')) digits = '62' + digits;
  return digits;
}

/**
 * Validasi nomor HP Indonesia (hasil normalisasi harus `62` + `8…`, 10-15 digit).
 * Contoh valid: `08123456789`, `+62 812-3456-7890`, `628123456789`.
 */
export function isValidPhone(raw: string): boolean {
  return /^628\d{7,12}$/.test(normalizePhone(raw));
}

/** Tampilan nomor untuk manusia: `0812-3456-7890` (bila memungkinkan). */
export function formatPhoneDisplay(raw: string): string {
  const p = normalizePhone(raw);
  if (!/^62\d{8,13}$/.test(p)) return String(raw || '');
  const local = '0' + p.slice(2);
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3');
}
