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
import { decryptSecret } from '@/lib/ai-crypto';
import { consumeBackupCode, verifyTotp } from '@/lib/totp';

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: 'Email & Password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        totp: { label: 'Kode 2FA', type: 'text' },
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

        // 2FA wajib untuk akun admin yang mengaktifkannya.
        if (user.twoFactorEnabled) {
          const token = String(credentials?.totp ?? '').trim();
          if (!token) return null;
          let valid = false;
          if (/^\d{6}$/.test(token.replace(/\s+/g, '')) && user.twoFactorSecret) {
            try {
              valid = verifyTotp(decryptSecret(user.twoFactorSecret), token);
            } catch {
              valid = false;
            }
          }
          if (!valid) {
            const remaining = consumeBackupCode(user.twoFactorBackupCodes, token);
            if (remaining) {
              await prisma.user.update({
                where: { id: user.id },
                data: { twoFactorBackupCodes: remaining },
              });
              valid = true;
            }
          }
          if (!valid) return null;
        }

        return {
          id: user.id,
          name: user.fullName,
          email: user.email ?? undefined,
          role: user.role,
          sessionVersion: user.sessionVersion,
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
    /**
     * Cek berkala `sessionVersion` untuk mendukung "putuskan semua perangkat".
     * Dicek maksimal tiap 5 menit agar tidak membebani database.
     */
    async jwt({ token, user }) {
      if (user) {
        token.uid = (user as { id?: string }).id;
        token.role = (user as { role?: string }).role;
        token.sessionVersion = (user as { sessionVersion?: number }).sessionVersion ?? 0;
        token.svCheckedAt = Date.now();
        return token;
      }

      const uid = token.uid as string | undefined;
      if (!uid) return token;
      const last = Number(token.svCheckedAt ?? 0);
      if (Date.now() - last < 5 * 60 * 1000) return token;

      const dbUser = await prisma.user.findUnique({
        where: { id: uid },
        select: { isActive: true, role: true, sessionVersion: true },
      });
      if (!dbUser || !dbUser.isActive || Number(token.sessionVersion ?? 0) !== dbUser.sessionVersion) {
        token.uid = '';
        token.role = 'USER';
        token.revoked = true;
      } else {
        token.role = dbUser.role;
        token.sessionVersion = dbUser.sessionVersion;
      }
      token.svCheckedAt = Date.now();
      return token;
    },
    async signIn({ user, account, profile }) {
      if (account?.provider !== 'google') return true;

      const googleProfile = profile as { email?: unknown; email_verified?: unknown } | null;
      // Google provider sudah memvalidasi token OAuth. Beberapa versi/provider
      // adapter tidak meneruskan `email_verified` sebagai boolean (atau tidak
      // meneruskannya sama sekali), jadi hanya nilai eksplisit false yang
      // ditolak. Email tetap wajib cocok dengan user KM7 aktif di database.
      const email = String(user.email ?? googleProfile?.email ?? '').trim().toLowerCase();
      const emailVerificationRejected =
        googleProfile?.email_verified === false || googleProfile?.email_verified === 'false';
      if (!email || emailVerificationRejected) return false;

      const dbUser = await prisma.user.findUnique({ where: { email } });
      if (!dbUser || !dbUser.isActive || (dbUser.role !== 'ADMIN' && dbUser.role !== 'EMPLOYEE')) {
        return false;
      }
      // Akun ber-2FA harus login lewat email+password+TOTP, bukan OAuth.
      if (dbUser.twoFactorEnabled) return false;

      // JWT callback memakai data ini agar role Google tidak pernah dipercaya
      // dari profile OAuth, melainkan selalu dari database KM7.
      const appUser = user as typeof user & { role?: string; sessionVersion?: number };
      appUser.id = dbUser.id;
      appUser.name = dbUser.fullName;
      appUser.role = dbUser.role;
      appUser.sessionVersion = dbUser.sessionVersion;
      return true;
    },
  },
});
