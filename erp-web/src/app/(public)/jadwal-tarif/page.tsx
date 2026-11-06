import type { Metadata } from 'next';
import { JadwalTarif } from '@/components/landing/JadwalTarif';
import { PageHeader } from '@/components/landing/PageHeader';

export const metadata: Metadata = {
  title: 'Paket, Jadwal & Tarif — KM7 Minisoccer Arena',
  description:
    'Rate Card resmi KM7 Minisoccer Arena (per 2 jam) beserta jam operasional dan form booking dengan estimasi biaya otomatis.',
};

export default function JadwalTarifPage() {
  return (
    <>
      <PageHeader path="/jadwal-tarif" />
      <JadwalTarif />
    </>
  );
}
