import { BRAND, CONTACT_WA } from '@/lib/landing-data';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

const CONTACTS = [
  { icon: 'location_on', label: 'Alamat', value: BRAND.address },
  { icon: 'phone', label: 'Telepon', value: BRAND.phoneDisplay, href: `tel:+${BRAND.phoneRaw}` },
  { icon: 'chat', label: 'WhatsApp', value: BRAND.phoneDisplay, href: CONTACT_WA },
  { icon: 'public', label: 'Instagram', value: '@km7minisoccer', href: BRAND.instagram },
];
const MAP_LINK = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(BRAND.address)}`;

/** Section "Lokasi": peta + informasi kontak. */
export function Location() {
  return (
    <section id="kontak" className="w-full bg-white py-16 md:py-24">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <Reveal>
          <SectionHeading
            tone="light"
            icon="location_on"
            eyebrow="Lokasi"
            title={
              <>
                Temukan Kami di <span className="text-[#0B8A66]">Serpong Utara</span>
              </>
            }
            sub="Berlokasi strategis di Jl. Raya Serpong, mudah dijangkau dari BSD City, Alam Sutera, Gading Serpong, dan sekitarnya."
          />
        </Reveal>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-5">
          <Reveal className="lg:col-span-3">
            <div className="relative h-[320px] overflow-hidden rounded-[24px] border border-[#E5ECF3] bg-[#F7FAF9] lg:h-[440px]">
              <iframe
                src={BRAND.mapsEmbed}
                className="h-full w-full"
                style={{ border: 0 }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="Lokasi KM7 Minisoccer Serpong"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-[#102014]/85 to-transparent p-4 pt-14">
                <div className="text-white">
                  <p className="text-sm font-extrabold">KM7 Minisoccer Arena</p>
                  <p className="mt-0.5 text-xs text-white/75">Pondok Jagung, Serpong Utara</p>
                </div>
                <a
                  href={MAP_LINK}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs font-bold text-[#1F3321] transition hover:bg-[#EAF2E9] focus:outline-none focus:ring-4 focus:ring-white/30"
                >
                  Buka Maps
                  <span className="material-symbols-outlined text-[16px]">arrow_outward</span>
                </a>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.1} className="lg:col-span-2">
            <div className="flex h-full flex-col space-y-6 rounded-2xl border border-[#E5ECF3] bg-[#F7FAF9] p-6">
              <h3 className="text-base font-bold text-[#0A1A2F]">Informasi Kontak</h3>

              <div className="flex-1 space-y-4">
                {CONTACTS.map((c) => (
                  <div key={c.label} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#0B8A66]">
                      <span className="material-symbols-outlined text-[18px]">{c.icon}</span>
                    </span>
                    <div>
                      <span className="block text-[12px] font-semibold uppercase tracking-wider text-[#5C6B7F]">
                        {c.label}
                      </span>
                      {c.href ? (
                        <a
                          href={c.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[13px] leading-relaxed text-[#0B8A66] transition-colors hover:text-[#096F53]"
                        >
                          {c.value}
                        </a>
                      ) : (
                        <span className="text-[13px] leading-relaxed text-[#3E4F63]">{c.value}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <a
                href={CONTACT_WA}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B8A66] py-3.5 font-semibold text-white transition-all hover:bg-[#096F53]"
              >
                <span className="material-symbols-outlined text-[20px]">chat</span>
                <span>Chat Admin via WhatsApp</span>
              </a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
