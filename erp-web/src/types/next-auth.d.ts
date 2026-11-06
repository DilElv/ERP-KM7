import type { DefaultSession } from 'next-auth';

/**
 * Penambahan tipe NextAuth agar `session.user` & token JWT membawa `id` dan `role`.
 */
declare module 'next-auth' {
  interface User {
    role?: string;
  }

  interface Session {
    user: {
      id?: string;
      role?: string;
    } & DefaultSession['user'];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    uid?: string;
    role?: string;
  }
}
