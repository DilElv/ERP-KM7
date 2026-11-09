import type { Metadata } from 'next';
import { About } from '@/components/landing/About';
import { PageHeader } from '@/components/landing/PageHeader';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';
import { getPublishedCmsPage } from '@/lib/cms/repo';

export const metadata: Metadata = {
  title: 'Tentang Kami — KM7 Minisoccer Arena',
  description:
    'Profil KM7 Minisoccer Arena yang dikelola PT Manasya Anugerah Sejahtera: standar rumput sintetis, pencahayaan stadion, dan fasilitas pemain di Serpong Utara.',
};

export default async function TentangPage() {
  const page = await getPublishedCmsPage('about');
  if (page?.sections.length) return <CmsSectionRenderer document={page} />;
  return (
    <>
      <PageHeader path="/tentang" />
      <About />
    </>
  );
}
