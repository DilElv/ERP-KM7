import { z } from 'zod';
import { cmsHrefSchema } from './url';

export const mediaMetadataSchema = z.object({
  title: z.string().trim().max(120).default(''),
  altText: z.string().trim().max(180).default(''),
  caption: z.string().trim().max(180).default(''),
});
export const mediaRegistrationSchema = mediaMetadataSchema.extend({
  url: cmsHrefSchema.refine(url => url.length > 0),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']),
  sizeBytes: z.number().int().positive(),
  provider: z.string().max(40).default('local'),
}).superRefine((value, ctx) => {
  const max = value.mimeType.startsWith('video/') ? 20 * 1024 * 1024 : 5 * 1024 * 1024;
  if (value.sizeBytes > max) {
    ctx.addIssue({
      code: 'custom',
      path: ['sizeBytes'],
      message: value.mimeType.startsWith('video/')
        ? 'Ukuran video maksimal 20 MB.'
        : 'Ukuran gambar maksimal 5 MB.',
    });
  }
});

/** Compare JSON values rather than substrings (URLs can contain escaped characters). */
export function contentUsesMedia(content: unknown, url: string): boolean {
  if (typeof content === 'string') return content === url;
  if (Array.isArray(content)) return content.some(value => contentUsesMedia(value, url));
  if (content && typeof content === 'object') return Object.values(content).some(value => contentUsesMedia(value, url));
  return false;
}
