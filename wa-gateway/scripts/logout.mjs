/**
 * Menghapus sesi WhatsApp tersimpan (auth_state).
 * Jalankan bila ingin login dengan nomor lain atau sesi sudah logout.
 *
 *   npm run logout
 */

import path from 'node:path';
import { rm } from 'node:fs/promises';

const AUTH_DIR = process.env.GATEWAY_AUTH_DIR || path.join(process.cwd(), 'auth_state');

await rm(AUTH_DIR, { recursive: true, force: true });
console.log(`[wa-gateway] Sesi dihapus: ${AUTH_DIR}`);
console.log('[wa-gateway] Jalankan "npm start" lalu scan QR baru.');
