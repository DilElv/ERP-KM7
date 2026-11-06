/**
 * Konfigurasi NextAuth (Auth.js v5) lengkap — sisi server Node.
 *
 * Dua cara login:
 *   1. Password: { phone, password } — tidak bergantung pada WhatsApp.
 *   2. OTP WhatsApp: { phone, code } — opsi cadangan.
 */

import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { authConfig } from './auth.config';
import { prisma } from '@/lib/prisma';
import { normalizePhone, verifyOtp } from '@/lib/otp';
import { verifyPassword } from '@/lib/password';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: 'Password / OTP WhatsApp',
      credentials: {
        phone: { label: 'Nomor WhatsApp', type: 'text' },
        password: { label: 'Password', type: 'password' },
        code: { label: 'Kode OTP', type: 'text' },
      },
      async authorize(credentials, request) {
        const ipLimit = await checkRateLimit(`login:ip:${requestIp(request)}`, 12, 15 * 60 * 1000);
        if (!ipLimit.allowed) return null;

        const phone = normalizePhone(String(credentials?.phone ?? ''));
        if (!phone) return null;

        const phoneLimit = await checkRateLimit(`login:phone:${phone}`, 6, 15 * 60 * 1000);
        if (!phoneLimit.allowed) return null;

        const password = String(credentials?.password ?? '');
        if (password) {
          const user = await prisma.user.findUnique({ where: { phone } });
          if (!user || !user.isActive) return null;
          if (!verifyPassword(password, user.passwordHash)) return null;

          return {
            id: user.id,
            name: user.fullName,
            email: user.email ?? undefined,
            role: user.role,
          };
        }

        const code = String(credentials?.code ?? '').trim();
        if (!code) return null;

        const verified = await verifyOtp(phone, code);
        if (!verified.ok) return null;

        const user = await prisma.user.findUnique({ where: { phone } });
        if (!user || !user.isActive) return null;

        return {
          id: user.id,
          name: user.fullName,
          email: user.email ?? undefined,
          role: user.role,
        };
      },
    }),
    // SSO hanya diaktifkan bila kedua kredensial OAuth tersedia. Akun Google
    // tidak pernah membuat user baru otomatis; email harus lebih dulu dibuat
    // Admin sebagai ADMIN atau EMPLOYEE di database.
    ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID,
            clientSecret: process.env.AUTH_GOOGLE_SECRET,
          }),
        ]
      : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      if (account?.provider !== 'google') return true;

      const email = user.email?.trim().toLowerCase();
      const emailVerified = (profile as { email_verified?: unknown } | null)?.email_verified === true;
      if (!email || !emailVerified) return false;

      const dbUser = await prisma.user.findUnique({ where: { email } });
      if (!dbUser || !dbUser.isActive || (dbUser.role !== 'ADMIN' && dbUser.role !== 'EMPLOYEE')) {
        return false;
      }

      // JWT callback memakai data ini agar role Google tidak pernah dipercaya
      // dari profile OAuth, melainkan selalu dari database KM7.
      const appUser = user as typeof user & { role?: string };
      appUser.id = dbUser.id;
      appUser.name = dbUser.fullName;
      appUser.role = dbUser.role;
      return true;
    },
  },
});
