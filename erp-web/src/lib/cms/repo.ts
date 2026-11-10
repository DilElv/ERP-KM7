import { unstable_noStore as noStore } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { cmsDocumentSchema, type CmsDocument, type CmsPageKey } from './document';
import { contentUsesMedia } from './media';

/** Published only: draft cannot leak into public routes. */
export async function getPublishedCmsPage(key: CmsPageKey): Promise<CmsDocument | null> {
  noStore();
  const page = await prisma.cmsPage.findUnique({ where: { key }, select: { published: true } });
  if (!page?.published) return null;
  const parsed = cmsDocumentSchema.safeParse(page.published);
  return parsed.success ? parsed.data : null;
}

export async function cmsMediaIsUsed(url: string): Promise<boolean> {
  const pages = await prisma.cmsPage.findMany({ select: { draft: true, published: true } });
  if (pages.some((page) => contentUsesMedia(page.draft, url) || contentUsesMedia(page.published, url))) return true;
  const [settings, legacy] = await Promise.all([
    prisma.systemSetting.findMany({ where: { OR: [{ key: { startsWith: 'landing_' } }, { key: { startsWith: 'cms_global_' } }] }, select: { value: true } }),
    prisma.landingMedia.count({ where: { imageUrl: url } }),
  ]);
  return legacy > 0 || settings.some(setting => {
    if (setting.value === url) return true;
    try { return contentUsesMedia(JSON.parse(setting.value), url); } catch { return false; }
  });
}
