import type { Metadata } from 'next';
import type { CmsPageKey } from './document';
import { getPublishedCmsPage } from './repo';

export async function cmsMetadata(key: CmsPageKey, fallback: Metadata): Promise<Metadata> {
  const page = await getPublishedCmsPage(key);
  if (!page) return fallback;
  return {
    ...fallback,
    title: page.meta.title || fallback.title,
    description: page.meta.description || fallback.description,
    ...(page.meta.imageUrl ? { openGraph: { images: [page.meta.imageUrl] } } : {}),
    ...(page.meta.canonical ? { alternates: { canonical: page.meta.canonical } } : {}),
  };
}
