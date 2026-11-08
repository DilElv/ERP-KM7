import { prisma } from '@/lib/prisma';
import { unstable_noStore as noStore } from 'next/cache';

export type LandingMediaSection = 'GALLERY' | 'FACILITY';

export interface LandingMediaItem {
  id: string;
  section: LandingMediaSection;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  altText: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface LandingCmsData {
  logoUrl: string | null;
  heroImageUrl: string;
  heroBadge: string | null;
  heroTitle: string | null;
  heroDescription: string | null;
  pageBackgroundUrl: string | null;
  gallery: LandingMediaItem[];
  facilities: LandingMediaItem[];
}

const FALLBACK_HERO = '/background.jpg';
const CMS_KEYS = [
  'landing_logo_url',
  'landing_hero_image_url',
  'landing_hero_badge',
  'landing_hero_title',
  'landing_hero_description',
  'landing_page_background_url',
] as const;

/** Data CMS landing publik; selalu memiliki fallback aman bila belum diisi Admin. */
export async function getLandingCms(): Promise<LandingCmsData> {
  // Konten CMS harus langsung mencerminkan perubahan Admin dan tidak boleh
  // membuat build statis membutuhkan koneksi database.
  noStore();
  const [settings, media] = await Promise.all([
    prisma.systemSetting.findMany({ where: { key: { in: [...CMS_KEYS] } } }),
    prisma.landingMedia.findMany({
      where: { isActive: true },
      orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    }),
  ]);

  const values = new Map(settings.map((setting) => [setting.key, setting.value]));
  const items = media as LandingMediaItem[];
  return {
    logoUrl: values.get('landing_logo_url') || null,
    heroImageUrl: values.get('landing_hero_image_url') || FALLBACK_HERO,
    heroBadge: values.get('landing_hero_badge') || null,
    heroTitle: values.get('landing_hero_title') || null,
    heroDescription: values.get('landing_hero_description') || null,
    pageBackgroundUrl: values.get('landing_page_background_url') || null,
    gallery: items.filter((item) => item.section === 'GALLERY'),
    facilities: items.filter((item) => item.section === 'FACILITY'),
  };
}

export const isLandingSection = (value: unknown): value is LandingMediaSection =>
  value === 'GALLERY' || value === 'FACILITY';
