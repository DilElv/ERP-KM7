import { z } from 'zod';
import { cmsHrefSchema as href } from './url';

const id = z.string().uuid();
const text = (max: number) => z.string().trim().max(max);

const base = z.object({ id, isVisible: z.boolean().default(true) });

/** Google Maps embed yang diizinkan: hanya host Google dan path embed resmi. */
export function isAllowedMapsEmbed(value: string): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (!['www.google.com', 'google.com', 'maps.google.com'].includes(url.hostname)) return false;
    return url.pathname.startsWith('/maps/embed')
      || (url.pathname === '/maps' && url.searchParams.get('output') === 'embed');
  } catch {
    return false;
  }
}

/** URL embed aman; bila tidak diisi, bangun dari alamat/judul (bukan HTML mentah). */
export function googleMapsEmbedUrl(input: { embedUrl?: string; address?: string; title?: string }): string {
  if (input.embedUrl && isAllowedMapsEmbed(input.embedUrl)) return input.embedUrl;
  const query = (input.address || input.title || '').trim();
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
}

export const cmsSectionSchema = z.discriminatedUnion('type', [
  base.extend({
    type: z.literal('HERO'),
    config: z.object({ badge: text(80), title: text(140), highlight: text(80), description: text(360), imageUrl: href, ctaLabel: text(48), ctaHref: href }),
  }),
  base.extend({
    type: z.literal('TEXT'),
    config: z.object({ eyebrow: text(80), title: text(140), body: text(1200), align: z.enum(['LEFT', 'CENTER']).default('LEFT') }),
  }),
  base.extend({
    type: z.literal('FEATURES'),
    config: z.object({
      title: text(140),
      description: text(360),
      items: z.array(z.object({
        id,
        isVisible: z.boolean().default(true),
        icon: text(48),
        value: text(80),
        text: text(180),
      })).min(1).max(6),
    }),
  }),
  base.extend({
    type: z.literal('FIELDS'),
    config: z.object({
      eyebrow: text(80),
      title: text(140),
      description: text(360),
      items: z.array(z.object({
        id,
        isVisible: z.boolean().default(true),
        label: text(80),
        name: text(140),
        tag: text(100),
        text: text(360),
        imageUrl: href,
        altText: text(180).optional(),
        href,
      })).min(1).max(6),
    }),
  }),
  base.extend({
    type: z.literal('STEPS'),
    config: z.object({
      eyebrow: text(80),
      title: text(140),
      description: text(360),
      ctaLabel: text(48),
      ctaHref: href,
      items: z.array(z.object({
        id,
        isVisible: z.boolean().default(true),
        title: text(120),
        text: text(280),
      })).min(1).max(8),
    }),
  }),
  base.extend({
    type: z.literal('CARDS'),
    config: z.object({ title: text(140), description: text(360), cards: z.array(z.object({ id, isVisible: z.boolean().default(true), icon: text(48), title: text(100), body: text(280), href, imageUrl: href.optional(), altText: text(180).optional() })).min(1).max(12) }),
  }),
  base.extend({
    type: z.literal('GALLERY'),
    config: z.object({ title: text(140), description: text(360), items: z.array(z.object({ id, isVisible: z.boolean().default(true), imageUrl: href, altText: text(180), caption: text(180) })).min(1).max(24) }),
  }),
  base.extend({
    type: z.literal('FAQ'),
    config: z.object({ title: text(140), items: z.array(z.object({ id, isVisible: z.boolean().default(true), question: text(180), answer: text(800) })).min(1).max(20) }),
  }),
  base.extend({
    type: z.literal('CTA'),
    config: z.object({ title: text(140), body: text(360), buttonLabel: text(48), buttonHref: href, imageUrl: href.optional(), altText: text(180).optional() }),
  }),
  base.extend({
    type: z.literal('REVIEWS'),
    config: z.object({
      eyebrow: text(80),
      title: text(140),
      description: text(360),
      ctaLabel: text(48),
      ctaHref: href,
      limit: z.coerce.number().int().min(1).max(48).default(12),
    }),
  }),
  base.extend({
    type: z.literal('VIDEO'),
    config: z.object({
      eyebrow: text(80),
      title: text(140),
      description: text(360),
      videoUrl: href,
      posterUrl: href.optional(),
      caption: text(180),
      aspect: z.enum(['16:9', '9:16', '1:1']).default('16:9'),
    }),
  }),
  base.extend({
    type: z.literal('MAP'),
    config: z.object({
      title: text(140),
      description: text(360),
      address: text(240),
      mapsUrl: href,
      embedUrl: z.string().trim().max(600).refine(
        (value) => value === '' || isAllowedMapsEmbed(value),
        'Embed map harus URL https://www.google.com/maps/embed yang valid.'
      ).default(''),
    }),
  }),
]);

export type CmsSection = z.infer<typeof cmsSectionSchema>;

export const cmsDocumentSchema = z.object({
  version: z.literal(1),
  meta: z.object({ title: text(120), description: text(320), imageUrl: href.optional(), canonical: href.optional() }),
  sections: z.array(cmsSectionSchema).max(40),
}).superRefine((document, ctx) => {
  const ids = new Set<string>();
  document.sections.forEach((section, index) => {
    const check = (value: string) => {
      if (ids.has(value)) ctx.addIssue({ code: 'custom', path: ['sections', index], message: 'ID section/item harus unik.' });
      ids.add(value);
    };
    check(section.id);
    if (section.type === 'CARDS') section.config.cards.forEach(item => check(item.id));
    if (section.type === 'GALLERY' || section.type === 'FAQ') section.config.items.forEach(item => check(item.id));
  });
});
export type CmsDocument = z.infer<typeof cmsDocumentSchema>;

export const CMS_PAGE_KEYS = ['home', 'about', 'facilities', 'location', 'reviews'] as const;
export type CmsPageKey = (typeof CMS_PAGE_KEYS)[number];
export const isCmsPageKey = (value: string): value is CmsPageKey => (CMS_PAGE_KEYS as readonly string[]).includes(value);

export const emptyCmsDocument = (title = 'KM7 Minisoccer Arena'): CmsDocument => ({
  version: 1,
  meta: { title, description: '' },
  sections: [],
});
