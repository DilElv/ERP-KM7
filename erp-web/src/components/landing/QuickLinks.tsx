import Link from 'next/link';
import { CONTACT_WA, NAV_LINKS, PAGE_HEADERS } from '@/lib/landing-data';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

/**
 * Kartu navigasi di beranda: mengarahkan pengunjung ke halaman-halaman
 * profil perusahaan, supaya informasi tidak menumpuk di satu halaman.
 */
export function QuickLinks() {
  return (
    <section className="bg-white py-16 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <SectionHeading
          center
          tone="light"
          icon="explore"
          eyebrow="Jelajahi Halaman"
          title={
            <>
              Semua Informasi KM7, <span className="text-[#0B8A66]">Terpisah Rapi</span>
            </>
          }
          sub="Pilih halaman di bawah ini supaya Anda tidak perlu menggulir satu halaman panjang."
        />

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NAV_LINKS.map((link, i) => {
            const meta = PAGE_HEADERS[link.href];
            if (!meta) return null;

            return (
              <Reveal key={link.href} delay={i * 0.05} className="h-full">
                <Link
                  href={link.href}
                  className="group flex h-full flex-col rounded-2xl border border-[#E5ECF3] bg-[#F7FAF9] p-6 transition-all hover:-translate-y-0.5 hover:border-[#12B886]/40 hover:bg-white hover:shadow-[0_18px_40px_rgba(10,26,47,0.10)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F7F1] text-[#0B8A66]">
                      <span className="material-symbols-outlined text-[23px]">{meta.icon}</span>
                    </span>
                    <span className="material-symbols-outlined text-[20px] text-[#9AA8B8] transition-transform group-hover:translate-x-1 group-hover:text-[#0B8A66]">
                      arrow_forward
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-bold text-[#0A1A2F]">{meta.eyebrow}</h3>
                  <p className="mt-2 flex-1 text-[13px] leading-relaxed text-[#5C6B7F]">
                    {meta.summary}
                  </p>
                </Link>
              </Reveal>
            );
          })}

          <Reveal delay={NAV_LINKS.length * 0.05} className="h-full">
            <a
              href={CONTACT_WA}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex h-full flex-col rounded-2xl bg-[#0B8A66] p-6 transition-all hover:-translate-y-0.5 hover:bg-[#096F53] hover:shadow-[0_18px_40px_rgba(11,138,102,0.25)]"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white">
                  <span className="material-symbols-outlined text-[23px]">chat</span>
                </span>
                <span className="material-symbols-outlined text-[20px] text-white/60 transition-transform group-hover:translate-x-1 group-hover:text-white">
                  open_in_new
                </span>
              </div>
              <h3 className="mt-5 text-base font-bold text-white">Tanya Langsung Admin</h3>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-white/80">
                Butuh cepat? Chat WhatsApp kami untuk cek slot kosong hari ini.
              </p>
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
