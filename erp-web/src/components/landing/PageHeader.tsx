import Link from 'next/link';
import { PAGE_HEADERS } from '@/lib/landing-data';

/**
 * Header standar untuk halaman profil perusahaan (selain beranda).
 *
 * Versi terang: latar putih dengan garis bawah halus, teks navy,
 * aksen green. Jarak atas disiapkan untuk navbar `fixed`.
 */
export function PageHeader({ path }: { path: string }) {
  const meta = PAGE_HEADERS[path];
  if (!meta) return null;

  return (
    <section className="relative w-full overflow-hidden border-b border-[#E4EBF2] bg-[#F6F8F7] pb-12 pt-28 md:pb-14">
      <div className="pointer-events-none absolute -top-40 right-0 h-[420px] w-[560px] rounded-full bg-[#12B886]/10 blur-[140px]" />

      <div className="relative mx-auto max-w-[1200px] px-4 lg:px-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#8C99AA]">
          <Link href="/" className="transition-colors hover:text-[#0B8A66]">
            Beranda
          </Link>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <span className="font-medium text-[#0B7A5C]">{meta.eyebrow}</span>
        </nav>

        <div className="mt-5 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#12B886]/25 bg-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#0B7A5C]">
              <span className="material-symbols-outlined text-[15px] leading-none">{meta.icon}</span>
              <span>{meta.eyebrow}</span>
            </span>

            <h1 className="mt-4 text-[32px] font-extrabold leading-[1.1] tracking-tight text-[#0A1A2F] sm:text-[44px]">
              {meta.title}
            </h1>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[#5C6B7F]">
              {meta.subtitle}
            </p>
          </div>

          <Link
            href="/jadwal-tarif"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#0B8A66] px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#096F53]"
          >
            <span className="material-symbols-outlined text-[19px]">event_available</span>
            <span>Booking Lapangan</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
