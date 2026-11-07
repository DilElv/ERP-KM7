import { Hero } from '@/components/landing/Hero';
import { CtaBand } from '@/components/landing/home/CtaBand';
import { FacilitiesShowcase } from '@/components/landing/home/FacilitiesShowcase';
import { GalleryStrip } from '@/components/landing/home/GalleryStrip';
import { FieldShowcase } from '@/components/landing/home/FieldShowcase';
import { HowToBook } from '@/components/landing/home/HowToBook';
import { Location } from '@/components/landing/Location';
import { getLandingCms } from '@/lib/landing-cms';

/**
 * Beranda Company Profile.
 *
 * Company profile satu halaman. Ulasan tidak dimuat di beranda karena hanya
 * ulasan terverifikasi yang boleh ditampilkan.
 */
export default async function HomePage() {
  const cms = await getLandingCms();
  return (
    <div className="bg-[#F8F7F2]">
      <Hero cms={cms} />
      <FieldShowcase />
      <HowToBook />
      <FacilitiesShowcase media={cms.facilities} />
      <GalleryStrip items={cms.gallery} />
      <Location />
      <CtaBand />
    </div>
  );
}
