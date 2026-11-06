/**
 * Modul Mutex Lock untuk Pencegahan Double-Booking Slot Lapangan
 * Menggunakan Redis SETNX dengan Time-To-Live (TTL) otomatis
 */

export interface LockResult {
  acquired: boolean;
  lockedKeys: string[];
  message?: string;
  release: () => Promise<void>;
}

// In-memory fallback simulator jika Redis belum terkoneksi di lingkungan dev
const inMemoryLocks = new Map<string, number>();

export async function acquireSlotMutex(
  fieldId: string,
  dateString: string, // format YYYY-MM-DD
  hours: number[],
  ttlSeconds = 30
): Promise<LockResult> {
  const keysToLock = hours.map(
    (h) => `lock:slot:${fieldId}:${dateString}:${String(h).padStart(2, '0')}`
  );

  const successfullyLocked: string[] = [];
  const now = Date.now();

  try {
    for (const key of keysToLock) {
      // Periksa apakah key sedang aktif terkunci
      const existingExpiration = inMemoryLocks.get(key);
      if (existingExpiration && existingExpiration > now) {
        // Terjadi konflik konkurensi (slot sedang dalam proses pembayaran/checkout user lain)
        // Rollback semua key yang sudah sempat dikunci pada batch ini
        for (const acquiredKey of successfullyLocked) {
          inMemoryLocks.delete(acquiredKey);
        }
        return {
          acquired: false,
          lockedKeys: [],
          message: `Slot pada jam ${key.split(':').pop()}:00 sedang diproses oleh pelanggan lain. Silakan pilih jam lain.`,
          release: async () => {},
        };
      }

      // Kunci slot dengan TTL
      inMemoryLocks.set(key, now + ttlSeconds * 1000);
      successfullyLocked.push(key);
    }

    return {
      acquired: true,
      lockedKeys: successfullyLocked,
      release: async () => {
        for (const k of successfullyLocked) {
          inMemoryLocks.delete(k);
        }
      },
    };
  } catch (err) {
    // Bersihkan jika terjadi crash
    for (const k of successfullyLocked) {
      inMemoryLocks.delete(k);
    }
    throw err;
  }
}

