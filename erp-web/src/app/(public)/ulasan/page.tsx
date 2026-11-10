import type { Metadata } from 'next';
import Link from 'next/link';
import { cmsMetadata } from '@/lib/cms/metadata';
import { getPublishedCmsPage } from '@/lib/cms/repo';
import { isSafeCmsUrl } from '@/lib/cms/url';
import { PageHeader } from '@/components/landing/PageHeader';
import { ReviewForm } from '@/components/landing/ReviewForm';
import { getApprovedReviews, getReviewStats, type ReviewRecord, type ReviewStats } from '@/lib/repo/review.repo';

const fallbackMetadata: Metadata = {
  title: 'Ulasan Komunitas — KM7 Minisoccer Arena',
  description:
    'Ulasan komunitas sepak bola yang bermain di KM7 Minisoccer Arena, Pondok Jagung, Serpong Utara, Tangerang Selatan.',
};

export const generateMetadata = () => cmsMetadata('reviews', fallbackMetadata);

// Ulasan dibaca dari database setiap request agar hasil verifikasi admin
// langsung tampil tanpa rebuild.
export const dynamic = 'force-dynamic';

function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <div className="flex items-center gap-0.5 text-[#F5A524]">
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className="material-symbols-outlined leading-none"
          style={{ fontSize: `${size}px` }}
        >
          {n <= value ? 'star' : 'star_border'}
        </span>
      ))}
    </div>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const EMPTY_STATS: ReviewStats = {
  count: 0,
  average: 0,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
};

export default async function UlasanPage() {
  const page = await getPublishedCmsPage('reviews');
  const section = page?.sections.find((item) => item.type === 'REVIEWS' && item.isVisible);
  const config = section?.type === 'REVIEWS' ? section.config : null;
  const limit = config?.limit ?? 24;
  const eyebrow = config?.eyebrow || 'Review Komunitas';
  const title = config?.title || 'Ulasan Terverifikasi untuk KM7';
  const description = config?.description || 'Hanya ulasan yang benar-benar dikirim pelanggan dan disetujui admin yang tampil di sini.';
  const ctaLabel = config?.ctaLabel || 'Cek Jadwal & Tarif';
  const ctaHref = config?.ctaHref && isSafeCmsUrl(config.ctaHref) ? config.ctaHref : '/jadwal-tarif';
  let reviews: ReviewRecord[] = [];
  let stats: ReviewStats = EMPTY_STATS;

  try {
    [reviews, stats] = await Promise.all([getApprovedReviews(limit), getReviewStats()]);
  } catch (err) {
    console.error('[ulasan] gagal memuat ulasan:', err);
  }

  return (
    <>
      {!config && <PageHeader path="/ulasan" />}

      <section className="bg-white py-14 md:py-20">
        <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
          {config && (
            <div className="mb-8 max-w-3xl">
              <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#0B8A66]">{eyebrow}</p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.03em] text-[#0A1A2F] sm:text-4xl">{title}</h1>
              <p className="mt-3 text-sm leading-relaxed text-[#5C6B7F]">{description}</p>
              <Link href={ctaHref} className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#0B8A66] px-5 text-sm font-bold text-white">
                {ctaLabel}
              </Link>
            </div>
          )}
          <div className="grid gap-10 lg:grid-cols-[1fr_400px]">
            {/* Kolom ulasan */}
            <div>
              {/* Ringkasan nyata */}
              <div className="flex flex-col gap-5 rounded-[28px] border border-[#E4EBF2] bg-[#F6F8F7] p-6 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
                <div className="text-center sm:text-left">
                  <p className="text-5xl font-extrabold leading-none text-[#0A1A2F]">
                    {stats.count > 0 ? stats.average.toFixed(1) : '—'}
                  </p>
                  <div className="mt-2 flex justify-center sm:justify-start">
                    <Stars value={Math.round(stats.average)} size={18} />
                  </div>
                  <p className="mt-1.5 text-xs text-[#5C6B7F]">
                    {stats.count > 0
                      ? `${reviews.length} dari ${stats.count} ulasan ditampilkan`
                      : 'Belum ada ulasan'}
                  </p>
                </div>

                <div className="flex-1 space-y-1.5">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const total = stats.count || 1;
                    const pct = Math.round((stats.distribution[n as 1 | 2 | 3 | 4 | 5] / total) * 100);
                    return (
                      <div key={n} className="flex items-center gap-2">
                        <span className="w-3 text-right text-[11px] font-semibold text-[#5C6B7F]">
                          {n}
                        </span>
                        <span className="material-symbols-outlined text-[13px] text-[#F5A524]">
                          star
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#E4EBF2]">
                          <span
                            className="block h-full rounded-full bg-[#12B886]"
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                        <span className="w-8 text-right text-[11px] text-[#8C99AA]">
                          {stats.distribution[n as 1 | 2 | 3 | 4 | 5]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daftar ulasan */}
              {reviews.length === 0 ? (
                <div className="mt-6 rounded-[28px] border border-dashed border-[#C9D6E3] bg-white p-10 text-center">
                  <span className="material-symbols-outlined text-[40px] leading-none text-[#0B8A66]">
                    rate_review
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-[#0A1A2F]">Belum ada ulasan</h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5C6B7F]">
                    Jadilah yang pertama berbagi pengalaman. Ulasan yang ditampilkan berasal dari
                    kiriman pelanggan dan hanya tayang setelah disetujui admin KM7.
                  </p>
                </div>
              ) : (
                <ul className="mt-6 space-y-4">
                  {reviews.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-[#E4EBF2] bg-white p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F7F1] text-sm font-bold text-[#0B8A66]">
                            {r.nama
                              .split(' ')
                              .map((w) => w[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                          <div>
                            <p className="text-sm font-bold text-[#0A1A2F]">{r.nama}</p>
                            <p className="text-[11px] text-[#8C99AA]">{formatDate(r.createdAt)}</p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Stars value={r.rating} />
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F7F1] px-2 py-0.5 text-[10px] font-bold text-[#0B7A5C]">
                            <span className="material-symbols-outlined text-[12px]">
                              reviews
                            </span>
                            Ulasan KM7
                          </span>
                        </div>
                      </div>
                      <p className="mt-3 text-[13px] leading-relaxed text-[#3E4F63]">{r.komentar}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Form */}
            <div className="lg:sticky lg:top-24 lg:self-start">
              <ReviewForm />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
