import type { Metadata } from 'next';
import { Location } from '@/components/landing/Location';
import { PageHeader } from '@/components/landing/PageHeader';

export const metadata: Metadata = {
  title: 'Lokasi & Kontak — KM7 Minisoccer Arena',
  description:
    'Alamat, peta, dan kontak KM7 Minisoccer Arena di Jl. Raya Serpong KM 7, Serpong Utara, Tangerang Selatan.',
};

export default function LokasiPage() {
  return (
    <>
      <PageHeader path="/lokasi" />
      <Location />
    </>
  );
}
