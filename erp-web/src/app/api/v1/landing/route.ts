import { NextResponse } from 'next/server';
import { getLandingCms } from '@/lib/landing-cms';

/** Data visual publik yang aman untuk Navbar/logo tanpa mengekspos pengaturan admin. */
export async function GET() {
  const cms = await getLandingCms();
  return NextResponse.json({ success: true, logoUrl: cms.logoUrl });
}
