import type { Metadata } from 'next';
import { Facilities } from '@/components/landing/Facilities';
import { PageHeader } from '@/components/landing/PageHeader';

export const metadata: Metadata = {
  title: 'Fasilitas & Lapangan — KM7 Minisoccer Arena',
  description:
    'Spesifikasi Lapangan A (25×15m) dan Lapangan B (20×13m) KM7 Minisoccer Arena, lengkap dengan ruang ganti, shower, musholla, parkir luas, dan fasilitas pendukung.',
};

export default function FasilitasPage() {
  return (
    <>
      <PageHeader path="/fasilitas" />
      <Facilities />
    </>
  );
}
