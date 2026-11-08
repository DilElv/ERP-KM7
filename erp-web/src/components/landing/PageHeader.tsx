import Link from 'next/link';
import { PAGE_HEADERS } from '@/lib/landing-data';
import { getLandingCms } from '@/lib/landing-cms';

/**
 * Header standar untuk halaman profil perusahaan (selain beranda).
 *
 * Versi terang: latar putih dengan garis bawah halus, teks navy,
 * aksen green. Jarak atas disiapkan untuk navbar `fixed`.
 */
export async function PageHeader({ path }: { path: string }) {
  const meta = PAGE_HEADERS[path];
  if (!meta) return null;
  const cms = await getLandingCms();
  const background = cms.pageBackgroundUrl || cms.heroImageUrl || '/background.jpg';

  return (
    <section className="relative isolate w-full overflow-hidden border-b border-[#183D23]/20 bg-[#102014] pb-12 pt-28 text-white md:pb-16">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={background} alt="" aria-hidden="true" className="absolute inset-0 -z-30 h-full w-full object-cover object-center" />
      <div className="absolute inset-0 -z-20 bg-[#08150D]/80" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_80%_10%,rgba(180,232,132,0.18),transparent_26%),linear-gradient(90deg,rgba(8,21,13,0.92),rgba(8,21,13,0.66),rgba(8,21,13,0.48))]" />

      <div className="relative mx-auto max-w-[1200px] px-4 lg:px-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-white/58">
          <Link href="/" className="transition-colors hover:text-[#B4E884]">
            Beranda
          </Link>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <span className="font-medium text-[#B4E884]">{meta.eyebrow}</span>
        </nav>

        <div className="mt-5 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/90 backdrop-blur-sm">
              <span className="material-symbols-outlined text-[15px] leading-none">{meta.icon}</span>
              <span>{meta.eyebrow}</span>
            </span>

            <h1 className="mt-4 text-[36px] font-extrabold leading-[1.02] tracking-[-0.045em] text-white sm:text-[54px]">
              {meta.title}
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-white/72">
              {meta.subtitle}
            </p>
          </div>

          <Link
            href="/jadwal-tarif"
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-[#B4E884] px-6 py-3.5 text-sm font-extrabold text-[#183D23] transition hover:-translate-y-0.5 hover:bg-[#C7F39E] focus:outline-none focus:ring-4 focus:ring-[#B4E884]/30"
          >
            <span className="material-symbols-outlined text-[19px]">event_available</span>
            <span>Booking Lapangan</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
