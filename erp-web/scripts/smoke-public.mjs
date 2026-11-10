#!/usr/bin/env node
/** Read-only public release checks. Does not assert authenticated/DB health. */
const base = new URL(process.env.SMOKE_BASE_URL || 'https://kolu.sixstarsacademy.com');
let failures = 0;
for (const path of ['/', '/tentang', '/fasilitas', '/lokasi', '/ulasan', '/jadwal-tarif', '/login']) {
  try {
    const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const html = await response.text();
    if (!response.headers.get('content-type')?.includes('text/html')) throw Error('Expected HTML');
    const styles = [...html.matchAll(/<link\b[^>]*href="([^"]+\.css(?:\?[^"]*)?)"[^>]*>/g)].map(match => match[1].replaceAll('&amp;', '&'));
    if (!styles.length) throw Error('No CSS link found');
    for (const style of new Set(styles)) {
      const css = await fetch(new URL(style, base), { signal: AbortSignal.timeout(30000) });
      if (css.status !== 200 || !css.headers.get('content-type')?.includes('text/css')) throw Error(`Broken stylesheet: ${css.status} ${style}`);
      await css.arrayBuffer();
    }
    console.log(`PASS ${path}: HTML ${response.status}, ${new Set(styles).size} CSS 200 text/css`);
  } catch (error) { failures++; console.error(`FAIL ${path}: ${error.message}`); }
}
console.log('Read-only checks only; login, CMS publish, employee and finance require authenticated QA.');
process.exitCode = failures ? 1 : 0;
