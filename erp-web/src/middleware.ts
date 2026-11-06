/**
 * Middleware RBAC: menjaga halaman /admin dan /employee.
 *
 * Memakai `authConfig` (edge-safe, tanpa Prisma). Role dibaca dari JWT session.
 *   - /admin/*    → wajib role ADMIN
 *   - /employee/* → wajib role EMPLOYEE atau ADMIN
 */

import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from './auth.config';

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const role = (req.auth?.user as { role?: string } | undefined)?.role;
  const isLoggedIn = !!req.auth;

  const loginUrl = new URL(`/login?next=${encodeURIComponent(pathname)}`, req.nextUrl);

  if (pathname.startsWith('/admin') && (!isLoggedIn || role !== 'ADMIN')) {
    return NextResponse.redirect(loginUrl);
  }

  if (
    pathname.startsWith('/employee') &&
    (!isLoggedIn || (role !== 'EMPLOYEE' && role !== 'ADMIN'))
  ) {
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: ['/admin/:path*', '/employee/:path*'],
};
