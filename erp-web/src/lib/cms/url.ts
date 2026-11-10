import { z } from 'zod';

/** Reject protocol-relative URLs, browser-normalized backslashes and control characters. */
export function isSafeCmsUrl(value: string): boolean {
  if (/[\\\s\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

export const cmsHrefSchema = z.string().trim().max(500).refine(
  (value) => value === '' || isSafeCmsUrl(value),
  'Tautan harus berupa rute internal atau URL https:// yang valid.'
);
