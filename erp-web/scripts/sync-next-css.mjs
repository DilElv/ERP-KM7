/**
 * Next 15 kadang menghasilkan referensi hash CSS app yang berbeda dengan nama
 * file CSS global pada deployment incremental. Salin CSS global ke hash yang
 * direferensikan server agar route public tidak kehilangan styling.
 */
import { cpSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.env.NEXT_DIST_DIR || '.next');
const cssDir = path.join(root, 'static', 'css');
const appDir = path.join(root, 'server', 'app');
if (!existsSync(cssDir) || !existsSync(appDir)) process.exit(0);

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const target = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(target) : [target];
});

const globalCss = readdirSync(cssDir).find((file) => file.endsWith('.css'));
if (!globalCss) process.exit(0);

const expected = new Set();
for (const file of walk(appDir)) {
  if (!/\.(html|rsc|js)$/.test(file) || statSync(file).size > 5_000_000) continue;
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/\/_next\/static\/css\/([a-z0-9]+\.css)/g)) expected.add(match[1]);
}

for (const file of expected) {
  const destination = path.join(cssDir, file);
  if (!existsSync(destination)) {
    cpSync(path.join(cssDir, globalCss), destination);
    console.log(`[sync-next-css] restored ${file}`);
  }
}
