/**
 * Repositori Ulasan (tabel `reviews`) — PRD v2 §4 & §9.
 *
 * Alur: pelanggan mengirim ulasan (PENDING) → admin verifikasi →
 * hanya status APPROVED yang tampil di situs publik.
 */

import { prisma } from '@/lib/prisma';
import type { ReviewStatus } from '@prisma/client';

export interface ReviewRecord {
  id: string;
  bookingId: string | null;
  nama: string;
  rating: number;
  komentar: string;
  status: string;
  source: string;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface CreateReviewInput {
  nama: string;
  rating: number;
  komentar: string;
  telepon?: string;
  bookingCode?: string;
  source?: string;
  /** Admin dapat langsung menerbitkan ulasan tanpa antrean verifikasi. */
  status?: ReviewStatus;
}

const mapReview = (r: {
  id: string;
  bookingId: string | null;
  customerName: string;
  rating: number;
  comment: string;
  status: string;
  source: string;
  createdAt: Date;
  reviewedAt: Date | null;
  reviewedBy: string | null;
}): ReviewRecord => ({
  id: r.id,
  bookingId: r.bookingId,
  nama: r.customerName,
  rating: r.rating,
  komentar: r.comment,
  status: r.status,
  source: r.source,
  createdAt: r.createdAt.toISOString(),
  reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
  reviewedBy: r.reviewedBy,
});

/** Ulasan yang boleh tampil di situs publik. */
export async function getApprovedReviews(limit = 12): Promise<ReviewRecord[]> {
  const rows = await prisma.review.findMany({
    where: { status: 'APPROVED' },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map(mapReview);
}

export interface ReviewStats {
  count: number;
  average: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

/** Statistik nyata dari ulasan terverifikasi (bukan angka contoh). */
export async function getReviewStats(): Promise<ReviewStats> {
  const [agg, grouped] = await Promise.all([
    prisma.review.aggregate({ where: { status: 'APPROVED' }, _avg: { rating: true }, _count: true }),
    prisma.review.groupBy({ by: ['rating'], where: { status: 'APPROVED' }, _count: true }),
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as ReviewStats['distribution'];
  for (const g of grouped) {
    if (g.rating >= 1 && g.rating <= 5) {
      distribution[g.rating as 1 | 2 | 3 | 4 | 5] = g._count;
    }
  }

  return {
    count: agg._count,
    average: Number((agg._avg.rating ?? 0).toFixed(2)),
    distribution,
  };
}

/** Semua ulasan untuk panel admin (default: yang menunggu verifikasi). */
export async function listReviews(status?: ReviewStatus | 'ALL'): Promise<ReviewRecord[]> {
  const rows = await prisma.review.findMany({
    where: status && status !== 'ALL' ? { status } : undefined,
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take: 100,
  });
  return rows.map(mapReview);
}

/**
 * Simpan ulasan baru.
 * `bookingCode` opsional; bila diisi harus merujuk booking yang ada.
 */
export async function createReview(input: CreateReviewInput): Promise<ReviewRecord> {
  let bookingId: string | null = null;

  if (input.bookingCode) {
    const booking = await prisma.booking.findUnique({
      where: { bookingCode: input.bookingCode },
      select: { id: true, userId: true },
    });
    if (!booking) throw new Error('Kode booking tidak ditemukan.');
    bookingId = booking.id;
  }

  const created = await prisma.review.create({
    data: {
      bookingId,
      customerName: input.nama,
      customerPhone: input.telepon ?? null,
      rating: input.rating,
      comment: input.komentar,
      source: input.source ?? 'WEB',
      status: input.status ?? 'PENDING',
    },
  });

  return mapReview(created);
}

export async function updateReviewStatus(
  id: string,
  status: ReviewStatus,
  reviewedBy: string
): Promise<ReviewRecord | null> {
  const updated = await prisma.review.updateMany({
    where: { id },
    data: { status, reviewedBy, reviewedAt: new Date() },
  });
  if (updated.count === 0) return null;

  const row = await prisma.review.findUnique({ where: { id } });
  return row ? mapReview(row) : null;
}

export async function deleteReview(id: string): Promise<boolean> {
  const res = await prisma.review.deleteMany({ where: { id } });
  return res.count > 0;
}
