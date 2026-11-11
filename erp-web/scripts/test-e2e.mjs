#!/usr/bin/env node
/** Menjalankan suite E2E opt-in tanpa mencampurnya dengan unit test. */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = readdirSync(join(process.cwd(), 'tests', 'e2e'))
  .filter((file) => file.endsWith('.test.ts'))
  .map((file) => join('tests', 'e2e', file));

if (!files.length) {
  console.error('Tidak ada berkas tests/e2e-*.test.ts');
  process.exit(1);
}

const cli = join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
const result = spawnSync(process.execPath, [cli, '--test', ...files], { stdio: 'inherit' });
process.exit(result.status ?? 1);
