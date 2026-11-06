import Link from 'next/link';
import { CONTACT_WA, HERO, HERO_FACTS, OPERATING_HOURS } from '@/lib/landing-data';

/**
 * Hero utama — tema terang.
 *
 * Teks di kiri, foto arena dalam kartu di kanan, lalu strip fakta
 * dengan latar abu sangat muda. Navy hanya dipakai untuk teks.
 */
export function Hero() {
  return (
    <section className="relative w-full overflow-hidden bg-white pt-24">
      <div className="pointer-events-none absolute -top-24 right-0 h-[420px] w-[520px] rounded-full bg-[#12B886]/10 blur-[130px]" />
      <div className="pointer-events-none absolute -bottom-20 -left-24 h-[380px] w-[380px] rounded-full bg-[#E8F7F1] blur-[110px]" />

      <div className="relative mx-auto max-w-[1200px] px-4 lg:px-6">
        <div className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:gap-14 lg:py-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#12B886]/25 bg-[#E8F7F1] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0B7A5C]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#12B886]" />
              <span>{HERO.badge}</span>
            </span>

            <h1 className="mt-6 text-[38px] font-extrabold leading-[1.05] tracking-tight text-[#0A1A2F] sm:text-[52px] lg:text-[58px]">
              {HERO.titleLead}{' '}
              <span className="text-[#0B8A66]">{HERO.titleHighlight}</span>{' '}
              {HERO.titleTail}
            </h1>

            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#5C6B7F] sm:text-base">
              {HERO.description}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/jadwal-tarif"
                className="inline-flex items-center gap-2 rounded-full bg-[#0B8A66] px-6 py-3.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-[#096F53] hover:shadow-[0_12px_28px_rgba(11,138,102,0.25)]"
              >
                <span className="material-symbols-outlined text-[19px]">calendar_month</span>
                <span>Cek Jadwal &amp; Slot</span>
              </Link>
              <a
                href={CONTACT_WA}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[#DCE5EE] bg-white px-6 py-3.5 text-sm font-semibold text-[#0A1A2F] transition-colors hover:border-[#0B8A66]/40 hover:bg-[#F6F8F7]"
              >
                <span className="material-symbols-outlined text-[19px] text-[#0B8A66]">chat</span>
                <span>WhatsApp Admin</span>
              </a>
            </div>
          </div>

          <div className="relative">
            <div className="overflow-hidden rounded-[28px] border border-[#E4EBF2] bg-[#F6F8F7] shadow-[0_24px_60px_rgba(10,26,47,0.12)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={HERO.image}
                alt="Arena Lapangan KM7 Minisoccer Serpong di malam hari"
                className="h-[260px] w-full object-cover sm:h-[340px] lg:h-[420px]"
              />
            </div>

            {/* Kartu jam operasional */}
            <div className="absolute -bottom-6 left-4 right-4 rounded-2xl border border-[#E4EBF2] bg-white p-4 shadow-[0_18px_40px_rgba(10,26,47,0.14)] sm:left-6 sm:right-auto sm:w-[300px] sm:p-5">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0B7A5C]">
                <span className="material-symbols-outlined text-[16px]">schedule</span>
                <span>Jam Operasional</span>
              </div>
              <div className="mt-2.5 space-y-1.5">
                {OPERATING_HOURS.slice(0, 2).map((h) => (
                  <div key={h.label} className="flex items-center justify-between gap-3">
                    <span className="text-[12px] text-[#5C6B7F]">{h.label}</span>
                    <span className="text-[12px] font-semibold text-[#0A1A2F]">{h.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Strip fakta arena */}
      <div className="relative mt-8 border-y border-[#E4EBF2] bg-[#F6F8F7]">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-5 px-4 py-5 sm:grid-cols-3 lg:px-6">
          {HERO_FACTS.map((f) => (
            <div key={f.label} className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0B8A66] shadow-sm">
                <span className="material-symbols-outlined text-[20px]">{f.icon}</span>
              </span>
              <div>
                <p className="text-sm font-bold leading-tight text-[#0A1A2F]">{f.label}</p>
                <p className="text-xs text-[#5C6B7F]">{f.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
