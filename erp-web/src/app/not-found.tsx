import Link from 'next/link';

/**
 * Halaman 404 — dipakai Next.js otomatis untuk alamat yang tidak ada
 * (termasuk tautan booking/nota yang salah ketik).
 */
export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-outline-variant/20 bg-surface-container-low p-8 text-center shadow-xl">
        <span className="material-symbols-outlined text-[56px] leading-none text-secondary">
          sports_soccer
        </span>

        <p className="mt-4 text-5xl font-extrabold tracking-tight text-on-surface">404</p>
        <h1 className="mt-2 text-lg font-bold text-on-surface">Halaman tidak ditemukan</h1>
        <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
          Alamat yang Anda buka tidak tersedia atau sudah dipindahkan. Cek kembali tautannya,
          atau kembali ke beranda untuk memesan lapangan.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-on-secondary transition-all hover:brightness-110 hover:shadow-[0_12px_34px_rgba(78,222,163,0.35)]"
          >
            <span className="material-symbols-outlined text-[18px]">home</span>
            Kembali ke Beranda
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-outline-variant/40 px-6 py-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">login</span>
            Masuk Portal
          </Link>
        </div>
      </div>
    </main>
  );
}
