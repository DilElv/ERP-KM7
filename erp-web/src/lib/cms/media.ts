import { z } from 'zod';
import { cmsHrefSchema } from './url';

export const mediaMetadataSchema = z.object({
  title: z.string().trim().max(120).default(''),
  altText: z.string().trim().max(180).default(''),
  caption: z.string().trim().max(180).default(''),
});
export const mediaRegistrationSchema = mediaMetadataSchema.extend({
  url: cmsHrefSchema.refine(url => url.length > 0),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
  provider: z.string().max(40).default('local'),
});

/** Compare JSON values rather than substrings (URLs can contain escaped characters). */
export function contentUsesMedia(content: unknown, url: string): boolean {
  if (typeof content === 'string') return content === url;
  if (Array.isArray(content)) return content.some(value => contentUsesMedia(value, url));
  if (content && typeof content === 'object') return Object.values(content).some(value => contentUsesMedia(value, url));
  return false;
}
