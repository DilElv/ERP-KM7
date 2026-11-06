import type { Metadata } from 'next';
import { About } from '@/components/landing/About';
import { PageHeader } from '@/components/landing/PageHeader';

export const metadata: Metadata = {
  title: 'Tentang Kami — KM7 Minisoccer Arena',
  description:
    'Profil KM7 Minisoccer Arena yang dikelola PT Manasya Anugerah Sejahtera: standar rumput sintetis, pencahayaan stadion, dan fasilitas pemain di Serpong Utara.',
};

export default function TentangPage() {
  return (
    <>
      <PageHeader path="/tentang" />
      <About />
    </>
  );
}
