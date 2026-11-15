import Link from 'next/link';
import { FIELD_CARDS, HERO, SUPPORT_FACILITIES } from '@/lib/landing-data';
import type { LandingMediaItem } from '@/lib/landing-cms';
import { Reveal } from '../Reveal';

const SUPPORT_IMAGES = [
  'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=900&q=80',
];

export function LandingFacilities({ media = [] }: { media?: LandingMediaItem[] }) {
  const cmsPhotos = media.filter((item) => item.isActive).map((item) => item.imageUrl);
  const cards = [
    { title: 'Lapangan A', text: 'Arena utama 25×15m', image: cmsPhotos[0] || HERO.image || FIELD_CARDS[0].image, icon: 'sports_soccer' },
    { title: 'Lapangan B', text: 'Arena serbaguna 20×13m', image: cmsPhotos[1] || FIELD_CARDS[1].image, icon: 'stadium' },
    { title: SUPPORT_FACILITIES[2].title, text: SUPPORT_FACILITIES[2].text, image: cmsPhotos[2] || SUPPORT_IMAGES[0], icon: 'checkroom' },
    { title: SUPPORT_FACILITIES[1].title, text: SUPPORT_FACILITIES[1].text, image: cmsPhotos[3] || SUPPORT_IMAGES[1], icon: 'mosque' },
  ];

  return (
    <section id="fasilitas" className="scroll-mt-24 bg-[#F5F7F3] py-20 sm:py-28">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <Reveal className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#087A59]">Fasilitas kami</p>
            <h2 className="mt-3 max-w-2xl text-[38px] font-extrabold leading-[0.98] tracking-[-0.055em] text-[#10231B] sm:text-[58px]">
              Fasilitas lengkap untuk permainan yang lebih nyaman.
            </h2>
          </div>
          <Link href="/fasilitas" className="inline-flex min-h-11 items-center gap-2 self-start rounded-full border border-[#AFC5B7] px-4 py-2.5 text-xs font-extrabold text-[#176345] transition hover:-translate-y-0.5 hover:border-[#087A59] hover:bg-white sm:self-auto">
            Lihat semua fasilitas <span className="material-symbols-outlined text-[17px]">arrow_outward</span>
          </Link>
        </Reveal>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card, index) => (
            <Reveal key={card.title} delay={index * 0.06}>
              <article className="group relative h-[330px] overflow-hidden rounded-[24px] bg-[#123B2A] shadow-[0_12px_30px_rgba(5,38,24,0.12)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={card.image} alt={card.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,18,9,0.02)_20%,rgba(3,18,9,0.82)_100%)]" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#B4E884] text-[#10231B] shadow-lg">
                    <span className="material-symbols-outlined">{card.icon}</span>
                  </span>
                  <h3 className="text-xl font-extrabold tracking-tight">{card.title}</h3>
                  <p className="mt-1 text-xs text-white/75">{card.text}</p>
                </div>
                <span className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition group-hover:bg-[#B4E884] group-hover:text-[#10231B]">
                  <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
                </span>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
