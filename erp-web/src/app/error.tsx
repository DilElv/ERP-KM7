'use client';

import { useEffect } from 'react';

/**
 * Error boundary halaman (App Router).
 *
 * Sebelumnya, galat runtime di satu halaman menampilkan layar bawaan Next
 * yang gelap tanpa penjelasan. Sekarang pemakai melihat pesan Bahasa
 * Indonesia + tombol "Coba lagi" yang memicu render ulang bagian tersebut.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Jejak di konsol browser/server untuk memudahkan pelaporan.
    console.error('[KM7] Galat halaman:', error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-error/30 bg-surface-container-low p-8 text-center shadow-xl">
        <span className="material-symbols-outlined text-[56px] leading-none text-error">
          warning
        </span>

        <h1 className="mt-4 text-lg font-bold text-on-surface">Terjadi kesalahan</h1>
        <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
          Halaman ini gagal dimuat. Data Anda tidak hilang — silakan coba lagi. Bila tetap
          gagal, hubungi pengelola sistem.
        </p>

        {error?.message && (
          <p className="mt-4 rounded-xl border border-outline-variant/20 bg-surface-container px-3 py-2 text-left font-mono text-[12px] leading-relaxed text-on-surface-variant break-words">
            {error.message}
          </p>
        )}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-on-secondary transition-all hover:brightness-110"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            Coba Lagi
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-outline-variant/40 px-6 py-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">home</span>
            Ke Beranda
          </a>
        </div>
      </div>
    </main>
  );
}
