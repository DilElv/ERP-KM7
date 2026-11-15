import { OPERATING_HOURS, RATE_CARD, WEEKEND_RATE_PER_2_HOURS } from '@/lib/landing-data';
import { BookingForm, type BookingSelection } from './BookingForm';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

/** Section "Paket & Jadwal": jam operasional + KM7 Rate Card + form booking. */
export function JadwalTarif({ selection }: { selection?: BookingSelection }) {
  return (
    <section id="paket-jadwal" className="w-full bg-white py-16 md:py-24">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <Reveal>
          <SectionHeading
            tone="light"
            icon="calendar_month"
            eyebrow="Paket & Jadwal"
            title={
              <>
                KM7 Rate Card — <span className="text-[#0B8A66]">Transparan</span>, Tanpa Biaya
                Tersembunyi
              </>
            }
            sub="Semua harga adalah tarif resmi per 2 jam. Booking boleh per jam (dihitung pro-rata dari paket 2 jam)."
          />
        </Reveal>

        {/* Jam Operasional */}
        <Reveal delay={0.05}>
          <div className="mt-10 rounded-2xl border border-[#E5ECF3] bg-[#F7FAF9] p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#0B8A66]">
                <span className="material-symbols-outlined text-[20px]">schedule</span>
              </span>
              <h3 className="text-base font-bold text-[#0A1A2F]">Jam Operasional</h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {OPERATING_HOURS.map((h) => (
                <div
                  key={h.label}
                  className="rounded-xl border border-[#E5ECF3] bg-white p-4"
                >
                  <span className="block text-[12px] font-semibold uppercase tracking-wider text-[#5C6B7F]">
                    {h.label}
                  </span>
                  <span className="mt-1 block text-sm font-bold text-[#0A1A2F]">{h.value}</span>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="mt-10 grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
          {/* Rate Card */}
          <div className="grid grid-cols-1 gap-4">
            {RATE_CARD.map((b, i) => (
              <Reveal key={b.band} delay={i * 0.08}>
                <div
                  className={`relative rounded-2xl border p-6 ${
                    b.popular
                      ? 'border-transparent bg-[#081426] shadow-[0_24px_50px_rgba(10,26,47,0.25)]'
                      : 'border-[#E5ECF3] bg-white shadow-sm'
                  }`}
                >
                  {b.popular && (
                    <span className="absolute right-4 top-4 rounded-full bg-[#12B886] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#04140E]">
                      Populer
                    </span>
                  )}

                  <div className="flex items-center justify-between gap-3 pr-16">
                    <span
                      className={`text-lg font-bold ${b.popular ? 'text-white' : 'text-[#0A1A2F]'}`}
                    >
                      {b.band}
                    </span>
                    <span
                      className={`text-xs ${b.popular ? 'text-white/50' : 'text-[#5C6B7F]'}`}
                    >
                      {b.time}
                    </span>
                  </div>

                  <ul
                    className={`mt-4 space-y-3 border-t pt-4 ${
                      b.popular ? 'border-white/10' : 'border-[#E5ECF3]'
                    }`}
                  >
                    {b.rows.map((r, idx) => (
                      <li key={idx} className="flex items-center justify-between gap-3">
                        <span
                          className={`text-[13px] ${
                            b.popular ? 'text-white/65' : 'text-[#5C6B7F]'
                          }`}
                        >
                          {r.label}
                          {r.sub && (
                            <span
                              className={`block text-[11px] ${
                                b.popular ? 'text-white/40' : 'text-[#8C99AA]'
                              }`}
                            >
                              {r.sub}
                            </span>
                          )}
                        </span>
                        <span
                          className={`whitespace-nowrap text-sm font-bold ${
                            b.popular ? 'text-[#3DDCAB]' : 'text-[#0B8A66]'
                          }`}
                        >
                          {rupiah(r.price)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div
                    className={`mt-4 border-t pt-3 text-[11px] uppercase tracking-wider ${
                      b.popular ? 'border-white/10 text-white/40' : 'border-[#E5ECF3] text-[#8C99AA]'
                    }`}
                  >
                    Harga per 2 jam
                  </div>
                </div>
              </Reveal>
            ))}
            <p className="rounded-xl border border-[#E5ECF3] bg-[#F7FAF9] px-4 py-3 text-[12px] leading-relaxed text-[#5C6B7F]">
              Sabtu - Minggu berlaku tarif flat{' '}
              <strong className="font-bold text-[#0A1A2F]">{rupiah(WEEKEND_RATE_PER_2_HOURS)} per 2 jam</strong> untuk
              semua jam operasional (06:00 - 24:00 WIB).
            </p>
          </div>

          {/* Form Booking */}
          <Reveal delay={0.1}>
            <BookingForm initialSelection={selection} />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
