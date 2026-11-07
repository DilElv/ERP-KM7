import { Hero } from '@/components/landing/Hero';
import { CtaBand } from '@/components/landing/home/CtaBand';
import { FacilitiesShowcase } from '@/components/landing/home/FacilitiesShowcase';
import { GalleryStrip } from '@/components/landing/home/GalleryStrip';
import { FieldShowcase } from '@/components/landing/home/FieldShowcase';
import { HowToBook } from '@/components/landing/home/HowToBook';
import { Location } from '@/components/landing/Location';

/**
 * Beranda Company Profile.
 *
 * Company profile satu halaman. Ulasan tidak dimuat di beranda karena hanya
 * ulasan terverifikasi yang boleh ditampilkan.
 */
export default function HomePage() {
  return (
    <div className="bg-[#F8F7F2]">
      <Hero />
      <FieldShowcase />
      <HowToBook />
      <FacilitiesShowcase />
      <GalleryStrip />
      <Location />
      <CtaBand />
    </div>
  );
}
