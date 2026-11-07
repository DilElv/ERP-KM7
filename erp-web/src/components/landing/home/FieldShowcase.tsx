import Link from 'next/link';
import { FIELD_CARDS } from '@/lib/landing-data';
import { Reveal } from '../Reveal';

/** Pilihan lapangan dengan komposisi editorial: A sebagai feature, B sebagai pelengkap. */
export function FieldShowcase() {
  const [fieldA, fieldB] = FIELD_CARDS;

  return (
    <section id="lapangan" className="scroll-mt-20 bg-[#F8F7F2] py-16 md:py-28">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <Reveal className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#367440]">Pilih Lapangan</p>
            <h2 className="mt-4 text-[40px] font-extrabold leading-[0.98] tracking-[-0.055em] text-[#202A21] sm:text-[58px]">
              Sesuaikan arena dengan ritme permainanmu.
            </h2>
          </div>
          <p className="max-w-sm text-[15px] leading-relaxed text-[#667066]">
            Dua ukuran lapangan untuk format pertandingan yang berbeda. Pilih waktu main, lalu cek slot yang tersedia.
          </p>
        </Reveal>

        <div className="mt-10 grid gap-4 lg:grid-cols-12 lg:gap-5">
          <Reveal className="lg:col-span-8" delay={0.06}>
            <article className="group relative min-h-[480px] overflow-hidden rounded-[30px] bg-[#102014] p-6 text-white sm:min-h-[560px] sm:p-9">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fieldA.image} alt={fieldA.label} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-[1.035]" />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,21,13,0.88)_0%,rgba(8,21,13,0.5)_52%,rgba(8,21,13,0.12)_100%)]" />
              <div className="relative flex h-full min-h-[432px] flex-col justify-between sm:min-h-[488px]">
                <span className="w-fit rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] backdrop-blur-sm">{fieldA.label}</span>
                <div className="max-w-md">
                  <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#B4E884]">25×15m · Format 7v7</p>
                  <h3 className="mt-3 text-[34px] font-extrabold leading-[1.02] tracking-[-0.045em] sm:text-[48px]">{fieldA.name}</h3>
                  <p className="mt-4 text-[14px] leading-relaxed text-white/78 sm:text-[15px]">{fieldA.text}</p>
                  <Link href="/jadwal-tarif?field=A#booking-form" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#B4E884] px-5 py-3 text-sm font-extrabold text-[#183D23] transition hover:-translate-y-0.5 hover:bg-[#C7F39E] focus:outline-none focus:ring-4 focus:ring-[#B4E884]/30">
                    Cek Lapangan A <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
                  </Link>
                </div>
              </div>
            </article>
          </Reveal>

          <Reveal className="lg:col-span-4" delay={0.13}>
            <article className="group flex h-full min-h-[360px] flex-col overflow-hidden rounded-[30px] border border-[#DDE5DA] bg-white">
              <div className="relative h-52 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fieldB.image} alt={fieldB.label} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.035]" />
                <span className="absolute left-4 top-4 rounded-full bg-[#F8F7F2]/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-[#367440]">{fieldB.label}</span>
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#367440]">20×13m · 5v5 / 6v6</p>
                <h3 className="mt-3 text-[27px] font-extrabold leading-[1.05] tracking-[-0.04em] text-[#202A21]">{fieldB.name}</h3>
                <p className="mt-3 flex-1 text-[14px] leading-relaxed text-[#667066]">{fieldB.text}</p>
                <Link href="/jadwal-tarif?field=B#booking-form" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-extrabold text-[#367440] transition hover:text-[#1D5426] focus:outline-none focus:ring-4 focus:ring-[#367440]/15">
                  Cek Lapangan B <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
                </Link>
              </div>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
