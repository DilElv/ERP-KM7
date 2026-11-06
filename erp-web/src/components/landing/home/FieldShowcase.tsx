import Link from 'next/link';
import { FIELD_CARDS } from '@/lib/landing-data';

/** Pilihan dua lapangan KM7; informasi memakai data spesifikasi yang tersedia. */
export function FieldShowcase() {
  return (
    <section id="lapangan" className="scroll-mt-20 bg-[#F8F7F2] py-20 md:py-28">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-6">
        <div className="max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42834B]">Pilihan Lapangan</p>
          <h2 className="mt-4 text-4xl font-extrabold leading-[1.08] tracking-[-0.04em] text-[#252924] sm:text-5xl">
            Dua Lapangan untuk Ritme Permainan yang Berbeda.
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-[#667066]">
            Pilih Lapangan A untuk format 7v7 atau Lapangan B untuk permainan tim yang lebih ringkas. Jadwal dan durasi dapat dipilih di halaman booking.
          </p>
          <Link href="/jadwal-tarif" className="mt-7 inline-flex items-center gap-3 rounded-full border border-[#D8DDD5] bg-white px-5 py-3 text-sm font-bold text-[#313A32] transition hover:border-[#42834B] hover:text-[#35713E]">
            Lihat semua jadwal <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {FIELD_CARDS.map((field) => {
            const code = field.label.endsWith('A') ? 'A' : 'B';
            return (
              <article key={field.label} className="group overflow-hidden rounded-[26px] bg-white shadow-[0_15px_35px_rgba(42,48,42,0.08)] ring-1 ring-black/[0.045]">
                <div className="relative h-72 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={field.image} alt={field.label} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                  <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#35713E]">{field.label}</span>
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-extrabold tracking-tight text-[#252924]">{field.name}</h3>
                  <p className="mt-2 min-h-[60px] text-[13px] leading-relaxed text-[#667066]">{field.text}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {field.tags.slice(0, 2).map((tag) => <span key={tag.text} className="rounded-full bg-[#F1F3ED] px-2.5 py-1 text-[10px] font-semibold text-[#526052]">{tag.text}</span>)}
                  </div>
                  <Link href={`/jadwal-tarif?field=${code}#booking-form`} className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#35713E] transition hover:text-[#285A30]">
                    Lihat Jadwal <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#42834B] text-white"><span className="material-symbols-outlined text-[16px]">arrow_outward</span></span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
