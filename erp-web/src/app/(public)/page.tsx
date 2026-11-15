import { Hero } from '@/components/landing/Hero';
import { cmsMetadata } from '@/lib/cms/metadata';
import { CtaBand } from '@/components/landing/home/CtaBand';
import { LandingFeatureStrip } from '@/components/landing/home/LandingFeatureStrip';
import { LandingFacilities } from '@/components/landing/home/LandingFacilities';
import { GalleryStrip } from '@/components/landing/home/GalleryStrip';
import { FieldShowcase } from '@/components/landing/home/FieldShowcase';
import { HowToBook } from '@/components/landing/home/HowToBook';
import { Location } from '@/components/landing/Location';
import { getLandingCms } from '@/lib/landing-cms';
import { getPublishedCmsPage } from '@/lib/cms/repo';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';

export const generateMetadata = () => cmsMetadata('home', {
  title: 'KM7 Minisoccer — ERP & Management System',
  description: 'Sistem Manajemen Minisoccer, Booking Engine, & Mini ERP untuk KM7 Minisoccer Serpong (PT Manasya Anugerah Sejahtera)',
});

/**
 * Beranda Company Profile.
 *
 * Company profile satu halaman. Ulasan tidak dimuat di beranda karena hanya
 * ulasan terverifikasi yang boleh ditampilkan.
 */
export default async function HomePage() {
  const [cms, dynamicPage] = await Promise.all([getLandingCms(), getPublishedCmsPage('home')]);
  if (dynamicPage?.sections.length) return <CmsSectionRenderer document={dynamicPage} />;
  return (
    <div className="bg-[#F8F7F2]">
      <Hero cms={cms} />
      <LandingFeatureStrip />
      <FieldShowcase />
      <HowToBook />
      <LandingFacilities media={cms.facilities} />
      <GalleryStrip items={cms.gallery} />
      <Location />
      <CtaBand />
    </div>
  );
}
