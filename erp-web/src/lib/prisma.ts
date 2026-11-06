/**
 * Prisma Client singleton.
 *
 * Disimpan di `globalThis` agar tidak membuat koneksi baru setiap hot-reload
 * di mode development. Dipakai oleh seluruh lapisan akses data server.
 */

import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { __km7Prisma?: PrismaClient };

export const prisma =
  globalForPrisma.__km7Prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.__km7Prisma = prisma;
