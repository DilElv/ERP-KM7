import { NextResponse } from 'next/server';
import { getLandingCms } from '@/lib/landing-cms';
import { prisma } from '@/lib/prisma';
import { getGlobalCms } from '@/lib/cms/global-repo';
import { isSafeCmsUrl } from '@/lib/cms/url';

/** Data visual publik yang aman untuk Navbar/logo tanpa mengekspos pengaturan admin. */
export async function GET() {
  const [cms, navigation] = await Promise.all([
    getLandingCms(),
    prisma.cmsNavigationItem.findMany({ where: { isActive: true }, orderBy: [{ location: 'asc' }, { sortOrder: 'asc' }] }),
  ]);
  const global = await getGlobalCms();
  const publishedNavigation = global ? [
    ...(global.header.length ? global.header.map(item => ({ ...item, location: 'HEADER' })) : navigation.filter(item => item.location === 'HEADER')),
    ...(global.footer.length ? global.footer.map(item => ({ ...item, location: 'FOOTER' })) : navigation.filter(item => item.location === 'FOOTER')),
  ] : navigation;
  return NextResponse.json({ success: true, logoUrl: global?.logoUrl || cms.logoUrl, global, navigation: publishedNavigation.filter(item => isSafeCmsUrl(item.href)) });
}
