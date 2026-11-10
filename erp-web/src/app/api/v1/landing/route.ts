import { NextResponse } from 'next/server';
import { getLandingCms } from '@/lib/landing-cms';
import { prisma } from '@/lib/prisma';

/** Data visual publik yang aman untuk Navbar/logo tanpa mengekspos pengaturan admin. */
export async function GET() {
  const [cms, navigation] = await Promise.all([
    getLandingCms(),
    prisma.cmsNavigationItem.findMany({ where: { isActive: true }, orderBy: [{ location: 'asc' }, { sortOrder: 'asc' }] }),
  ]);
  return NextResponse.json({ success: true, logoUrl: cms.logoUrl, navigation });
}
