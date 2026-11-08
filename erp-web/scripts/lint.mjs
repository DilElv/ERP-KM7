#!/usr/bin/env node
/**
 * Lint gate non-interaktif (tanpa ESLint) untuk CI.
 *
 * Memeriksa hal-hal yang paling berbahaya bila lolos ke produksi:
 *  - `debugger` tertinggal,
 *  - kunci/rahasia yang ter-hardcode,
 *  - `eval` / `new Function`,
 *  - file wajib ada.
 *
 * `console.log` hanya diperingatkan agar tidak memblokir kode lama.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const srcDir = join(root, 'src');
const errors = [];
const warnings = [];

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{35}/,
  /sk-[A-Za-z0-9]{20,}/,
  /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/,
];

const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (['node_modules', '.next', 'dist'].includes(entry)) continue;
      walk(full);
      continue;
    }
    if (!/\.(ts|tsx|js|mjs|cjs)$/.test(entry)) continue;
    inspect(full);
  }
};

const inspect = (file) => {
  const rel = relative(root, file).split(sep).join('/');
  const text = readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    const where = `${rel}:${index + 1}`;
    if (/\bdebugger\b/.test(line)) errors.push(`${where} debugger tertinggal`);
    if (/\beval\s*\(|new\s+Function\s*\(/.test(line)) errors.push(`${where} eval/new Function dilarang`);
    if (/console\.log\s*\(/.test(line)) warnings.push(`${where} console.log`);
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.test(line)) errors.push(`${where} kemungkinan rahasia ter-hardcode`);
    }
  });
};

const requiredFiles = [
  'src/app/api/v1/cron/health/route.ts',
  'src/app/api/v1/cron/sheets/route.ts',
  'src/app/api/v1/cron/maintenance/route.ts',
  'src/lib/cron-auth.ts',
  'src/lib/totp.ts',
  'prisma/schema.prisma',
];

for (const file of requiredFiles) {
  try {
    statSync(join(root, file));
  } catch {
    errors.push(`file wajib tidak ditemukan: ${file}`);
  }
}

walk(srcDir);

for (const warning of warnings) console.warn(`WARN  ${warning}`);
for (const error of errors) console.error(`ERROR ${error}`);

console.log(
  `\nLint selesai: ${errors.length} error, ${warnings.length} peringatan.`
);
process.exit(errors.length > 0 ? 1 : 0);
