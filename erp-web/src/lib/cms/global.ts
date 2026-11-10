import { z } from 'zod';
import { cmsHrefSchema } from './url';

const text = (max: number) => z.string().trim().max(max).default('');
export const globalCmsSchema = z.object({
  brandName: text(100), logoUrl: cmsHrefSchema.default(''), faviconUrl: cmsHrefSchema.default(''),
  footerDescription: text(600), address: text(400), phone: z.string().regex(/^[+\d ()-]*$/).max(40).default(''),
  whatsapp: cmsHrefSchema.default(''), email: z.union([z.literal(''), z.string().email().max(180)]).default(''),
  instagram: cmsHrefSchema.default(''), mapsUrl: cmsHrefSchema.default(''), operatingHours: text(400),
  bookingLabel: text(60), bookingHref: cmsHrefSchema.default(''),
  header: z.array(z.object({ label: z.string().trim().min(1).max(60), href: cmsHrefSchema.refine(Boolean) })).max(30).default([]),
  footer: z.array(z.object({ label: z.string().trim().min(1).max(60), href: cmsHrefSchema.refine(Boolean) })).max(30).default([]),
});
export type GlobalCms = z.infer<typeof globalCmsSchema>;
