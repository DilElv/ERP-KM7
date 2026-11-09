import { unstable_noStore as noStore } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { cmsDocumentSchema, type CmsDocument, type CmsPageKey } from './document';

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
  return pages.some((page) => JSON.stringify(page.draft).includes(url) || JSON.stringify(page.published).includes(url));
}
