/**
 * Set / ganti password akun ERP dari CLI.
 *
 * Pemakaian (dijalankan di folder erp-web):
 *   node scripts/set-password.mjs 6289629116188 "PasswordBaru123!"
 *
 * Tidak memakai `db:seed` dan tidak mengubah data lain.
 */

import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return;
  try {
    const envPath = path.join(process.cwd(), '.env');
    const raw = readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const match = line.match(/^DATABASE_URL=(.*)$/);
      if (!match) continue;
      process.env.DATABASE_URL = match[1].trim().replace(/^"(.*)"$/, '$1');
      return;
    }
  } catch {
    /* biarkan Prisma memberi error yang jelas */
  }
}

function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  if (!digits.startsWith('62') && digits.length <= 13) digits = '62' + digits;
  return digits;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

const [rawPhone, password] = process.argv.slice(2);
if (!rawPhone || !password) {
  console.error('Pemakaian: node scripts/set-password.mjs <nomor> <password>');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Password minimal 8 karakter.');
  process.exit(1);
}

loadDatabaseUrl();

const { PrismaClient } = await import('@prisma/client');
const prisma = new PrismaClient();

try {
  const phone = normalizePhone(rawPhone);
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    console.error(`Akun dengan nomor ${phone} tidak ditemukan.`);
    process.exitCode = 1;
  } else {
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(password) },
    });
    console.log(`Password diperbarui untuk ${user.fullName} (${phone}, role ${user.role}).`);
  }
} finally {
  await prisma.$disconnect();
}
