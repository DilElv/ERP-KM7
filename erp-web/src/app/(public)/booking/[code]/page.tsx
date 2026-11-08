import type { Metadata } from 'next';
import { PageHeader } from '@/components/landing/PageHeader';
import CustomerBookingDetail from '@/components/booking/CustomerBookingDetail';

export const metadata: Metadata = {
  title: 'Rincian Booking, DP & Pelunasan — KM7 Minisoccer Arena',
  description:
    'Lihat rincian tagihan booking, status DP/pelunasan, dan unggah bukti transfer Anda di KM7 Minisoccer Arena.',
};

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ phone?: string }>;
}) {
  const { code } = await params;
  const { phone } = await searchParams;
  return (
    <>
      <PageHeader path="/jadwal-tarif" />
      <CustomerBookingDetail bookingCode={code} initialPhone={phone ?? ''} />
    </>
  );
}
