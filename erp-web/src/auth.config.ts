/**
 * Konfigurasi NextAuth (Auth.js v5) yang AMAN untuk Edge/middleware.
 *
 * Bagian ini TIDAK boleh menyentuh Prisma/database, karena `middleware.ts`
 * berjalan di Edge Runtime. Provider yang butuh database (Credentials + OTP)
 * didaftarkan di `src/auth.ts` yang hanya dipakai di sisi server Node.
 */

import type { NextAuthConfig } from 'next-auth';

export const authConfig = {
  pages: { signIn: '/login' },
  // Portal operasional berisi keuangan dan data karyawan; sesi dibuat pendek
  // agar perangkat bersama tidak menyimpan akses terlalu lama.
  session: { strategy: 'jwt', maxAge: 12 * 60 * 60, updateAge: 60 * 60 },
  providers: [],
  callbacks: {
    /** Salin id & role pengguna ke dalam token JWT saat login. */
    jwt({ token, user }) {
      if (user) {
        token.uid = (user as { id?: string }).id;
        token.role = (user as { role?: string }).role;
      }
      return token;
    },
    /** Teruskan id & role dari token ke objek sesi yang dibaca UI/API. */
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.uid as string) ?? '';
        session.user.role = (token.role as string) ?? 'USER';
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
