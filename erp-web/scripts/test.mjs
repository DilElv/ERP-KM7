#!/usr/bin/env node
/** Menjalankan unit test lintas platform (Windows & Linux). */
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const dir = join(process.cwd(), 'tests');
const files = readdirSync(dir)
  .filter((file) => file.endsWith('.test.ts'))
  .map((file) => join('tests', file));

if (files.length === 0) {
  console.error('Tidak ada berkas tests/*.test.ts');
  process.exit(1);
}

const cli = join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
const result = spawnSync(process.execPath, [cli, '--test', ...files], {
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
