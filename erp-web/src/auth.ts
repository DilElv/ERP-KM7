/**
 * Konfigurasi NextAuth (Auth.js v5) lengkap — sisi server Node.
 *
 * Login utama memakai email + password. Nomor telepon tetap disimpan pada
 * profil user karena dipakai untuk WhatsApp bot, absensi, dan pendapatan parkir.
 * Untuk kompatibilitas akun karyawan lama, input berupa nomor telepon masih
 * dapat dipakai sebagai identitas login.
 */

import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { authConfig } from './auth.config';
import { prisma } from '@/lib/prisma';
import { normalizePhone } from '@/lib/otp';
import { verifyPassword } from '@/lib/password';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: 'Email & Password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, request) {
        const ipLimit = await checkRateLimit(`login:ip:${requestIp(request)}`, 12, 15 * 60 * 1000);
        if (!ipLimit.allowed) return null;

        const identifier = String(credentials?.email ?? '').trim();
        if (!identifier) return null;

        const isEmail = identifier.includes('@');
        const email = identifier.toLowerCase();
        const phone = isEmail ? '' : normalizePhone(identifier);
        if (!isEmail && !phone) return null;

        const accountKey = isEmail ? `email:${email}` : `phone:${phone}`;
        const accountLimit = await checkRateLimit(`login:${accountKey}`, 6, 15 * 60 * 1000);
        if (!accountLimit.allowed) return null;

        const password = String(credentials?.password ?? '');
        if (!password) return null;

        const user = isEmail
          ? await prisma.user.findUnique({ where: { email } })
          : await prisma.user.findUnique({ where: { phone } });
        if (!user || !user.isActive) return null;
        if (!verifyPassword(password, user.passwordHash)) return null;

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
