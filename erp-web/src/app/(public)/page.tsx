import { Hero } from '@/components/landing/Hero';
import { QuickLinks } from '@/components/landing/QuickLinks';
import { Advantages } from '@/components/landing/home/Advantages';
import { CtaBand } from '@/components/landing/home/CtaBand';
import { FacilitiesShowcase } from '@/components/landing/home/FacilitiesShowcase';
import { GalleryStrip } from '@/components/landing/home/GalleryStrip';
import { HowToBook } from '@/components/landing/home/HowToBook';
import { Services } from '@/components/landing/home/Services';

/**
 * Beranda Company Profile.
 *
 * Urutan section:
 * Hero → Fasilitas → Layanan → Cara Booking → Keunggulan → Galeri →
 * Jelajahi Halaman → CTA.
 *
 * Section review tidak lagi memakai testimoni contoh (PRD v2 §4); ulasan
 * terverifikasi punya halaman sendiri di `/ulasan`.
 */
export default function HomePage() {
  return (
    <>
      <Hero />
      <FacilitiesShowcase />
      <Services />
      <HowToBook />
      <Advantages />
      <GalleryStrip />
      <QuickLinks />
      <CtaBand />
    </>
  );
}
