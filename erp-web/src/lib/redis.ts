/** Koneksi Redis server-only untuk limiter dan cache operasional. */

import { createClient, type RedisClientType } from 'redis';

type GlobalRedis = {
  km7Redis?: RedisClientType;
  km7RedisConnecting?: Promise<RedisClientType | null>;
  km7RedisWarned?: boolean;
};

const globalRedis = globalThis as unknown as GlobalRedis;

function redisUrl(): string | null {
  const value = process.env.REDIS_URL?.trim();
  return value || null;
}

function warnOnce(message: string, error?: unknown) {
  if (globalRedis.km7RedisWarned) return;
  globalRedis.km7RedisWarned = true;
  console.warn(`[redis] ${message}`, error ?? '');
}

/**
 * Mengembalikan koneksi Redis siap pakai, atau `null` bila Redis belum
 * dikonfigurasi/tidak tersedia. Pemanggil tetap dapat memakai fallback aman.
 */
export async function getRedisClient(): Promise<RedisClientType | null> {
  const url = redisUrl();
  if (!url) return null;

  const existing = globalRedis.km7Redis;
  if (existing?.isReady) return existing;

  if (!globalRedis.km7RedisConnecting) {
    const client =
      existing ??
      createClient({
        url,
        socket: {
          connectTimeout: 1_500,
          reconnectStrategy: (retries) => (retries >= 3 ? false : Math.min(250 * (retries + 1), 1_000)),
        },
      });

    client.on('error', (error) => warnOnce('koneksi tidak tersedia; memakai fallback in-memory.', error));
    globalRedis.km7Redis = client;
    globalRedis.km7RedisConnecting = client
      .connect()
      .then(() => client)
      .catch((error) => {
        warnOnce('gagal terhubung; memakai fallback in-memory.', error);
        return null;
      })
      .finally(() => {
        globalRedis.km7RedisConnecting = undefined;
      });
  }

  return globalRedis.km7RedisConnecting;
}
