'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { isSafeCmsUrl } from '@/lib/cms/url';

type Review = { id: string; nama: string; rating: number; komentar: string; createdAt: string };
type Stats = { count: number; average: number };

export function ReviewsSection({
  eyebrow = 'Review Komunitas',
  title = 'Ulasan Terverifikasi',
  description = 'Hanya ulasan pelanggan yang sudah disetujui admin yang tampil di sini.',
  ctaLabel = 'Cek Jadwal & Tarif',
  ctaHref = '/jadwal-tarif',
  limit = 12,
}: {
  eyebrow?: string;
  title?: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
  limit?: number;
}) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<Stats>({ count: 0, average: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/reviews', { cache: 'no-store' })
      .then((response) => response.json())
      .then((data) => {
        if (cancelled || !data?.success) return;
        setReviews(Array.isArray(data.reviews) ? data.reviews.slice(0, limit) : []);
        setStats({ count: Number(data.stats?.count) || 0, average: Number(data.stats?.average) || 0 });
      })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [limit]);

  return (
    <section className="bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-[1100px] px-4 lg:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#087A59]">{eyebrow}</p>
            <h2 className="mt-3 text-[34px] font-extrabold leading-[1] tracking-[-0.05em] text-[#10231B] sm:text-[48px]">{title}</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[#617269]">{description}</p>
          </div>
          {stats.count > 0 && (
            <div className="rounded-2xl border border-[#DCE9E0] bg-[#F5FAF6] px-5 py-4 text-center">
              <p className="text-3xl font-black tracking-[-0.05em] text-[#10231B]">{stats.average.toFixed(1)}</p>
              <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-[#087A59]">{stats.count} ulasan</p>
            </div>
          )}
        </div>

        {loading ? <p className="mt-8 text-sm text-[#617269]">Memuat ulasan…</p> : reviews.length > 0 ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reviews.map((review) => (
              <article key={review.id} className="rounded-2xl border border-[#E1E9E2] bg-[#F8FBF8] p-5">
                <div className="flex items-center gap-1 text-[#F5A524]">
                  {[1, 2, 3, 4, 5].map((value) => <span key={value} className="material-symbols-outlined text-[17px]">{value <= review.rating ? 'star' : 'star_border'}</span>)}
                </div>
                <p className="mt-3 line-clamp-5 text-sm leading-relaxed text-[#34453B]">{review.komentar}</p>
                <p className="mt-4 text-xs font-extrabold text-[#10231B]">{review.nama}</p>
                <p className="mt-1 text-[11px] text-[#708077]">{new Date(review.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-8 rounded-2xl border border-dashed border-[#C9D8CC] bg-[#F8FBF8] p-6 text-sm text-[#617269]">Belum ada ulasan terverifikasi. Ulasan hanya muncul setelah pelanggan mengirim dan admin menyetujuinya.</p>
        )}

        {ctaLabel && isSafeCmsUrl(ctaHref) && (
          <div className="mt-8">
            <Link href={ctaHref} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#087A59] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#066749]">
              {ctaLabel} <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
