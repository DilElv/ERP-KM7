import { cmsMetadata } from '@/lib/cms/metadata';
import { getPublishedCmsPage } from '@/lib/cms/repo';
import { defaultHomeDocument } from '@/lib/cms/default-home';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';

export const generateMetadata = () => cmsMetadata('home', {
  title: 'KM7 Minisoccer — ERP & Management System',
  description: 'Sistem Manajemen Minisoccer, Booking Engine, & Mini ERP untuk KM7 Minisoccer Serpong (PT Manasya Anugerah Sejahtera)',
});

/**
 * Beranda company profile.
 *
 * Satu sumber konten: CMS `home`. Bila admin belum pernah mengisi section,
 * konten default yang mengikuti desain referensi tetap tampil. Ulasan tidak
 * dimuat di beranda karena hanya ulasan terverifikasi yang boleh ditampilkan.
 */
export default async function HomePage() {
  const page = await getPublishedCmsPage('home');
  const document = page?.sections.length ? page : defaultHomeDocument();
  return <CmsSectionRenderer document={document} />;
}
