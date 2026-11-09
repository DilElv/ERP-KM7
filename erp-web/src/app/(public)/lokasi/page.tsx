import type { Metadata } from 'next';
import { Location } from '@/components/landing/Location';
import { PageHeader } from '@/components/landing/PageHeader';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';
import { getPublishedCmsPage } from '@/lib/cms/repo';

export const metadata: Metadata = {
  title: 'Lokasi & Kontak — KM7 Minisoccer Arena',
  description:
    'Alamat, peta, dan kontak KM7 Minisoccer Arena di Jl. Raya Serpong KM.7 No.28, Pondok Jagung, Serpong Utara, Tangerang Selatan.',
};

export default async function LokasiPage() {
  const page = await getPublishedCmsPage('location');
  if (page?.sections.length) return <CmsSectionRenderer document={page} />;
  return (
    <>
      <PageHeader path="/lokasi" />
      <Location />
    </>
  );
}
