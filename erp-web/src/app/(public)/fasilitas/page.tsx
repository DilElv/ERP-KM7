import type { Metadata } from 'next';
import { Facilities } from '@/components/landing/Facilities';
import { PageHeader } from '@/components/landing/PageHeader';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';
import { getPublishedCmsPage } from '@/lib/cms/repo';

export const metadata: Metadata = {
  title: 'Fasilitas & Lapangan — KM7 Minisoccer Arena',
  description:
    'Spesifikasi Lapangan A (25×15m) dan Lapangan B (20×13m) KM7 Minisoccer Arena, lengkap dengan ruang ganti, shower, musholla, parkir luas, dan fasilitas pendukung.',
};

export default async function FasilitasPage() {
  const page = await getPublishedCmsPage('facilities');
  if (page?.sections.length) return <CmsSectionRenderer document={page} />;
  return (
    <>
      <PageHeader path="/fasilitas" />
      <Facilities />
    </>
  );
}
