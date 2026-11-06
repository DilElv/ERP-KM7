import Link from 'next/link';
import { BRAND, CONTACT_WA, NAV_LINKS, OPERATING_HOURS } from '@/lib/landing-data';

const SOCIAL = [
  { icon: 'photo_camera', href: BRAND.instagram, title: 'Instagram' },
  { icon: 'chat', href: CONTACT_WA, title: 'WhatsApp' },
  { icon: 'mail', href: `mailto:${BRAND.email}`, title: 'Email' },
];

/** Footer navy dengan brand, navigasi, kontak, dan jam operasional. */
export function Footer() {
  return (
    <footer className="w-full bg-[#071120]">
      <div className="mx-auto max-w-[1200px] px-4 py-14 lg:px-6 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="space-y-5 md:col-span-5">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-[#12283F] p-1.5">
                <span className="material-symbols-outlined text-[#12B886]">sports_soccer</span>
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-bold leading-none tracking-tight text-white">
                  {BRAND.short}
                </span>
                <span className="mt-0.5 text-[10px] uppercase leading-none tracking-widest text-[#12B886]">
                  {BRAND.arena}
                </span>
              </div>
            </div>

            <p className="max-w-sm text-sm leading-relaxed text-white/55">
              Dikelola oleh {BRAND.company}. Arena minisoccer premium di Serpong Utara dengan
              lapangan berkualitas dan fasilitas lengkap.
            </p>

            <div className="flex items-start gap-2.5 text-sm text-white/55">
              <span className="material-symbols-outlined mt-0.5 text-[18px] text-[#12B886]">
                location_on
              </span>
              <span className="leading-relaxed">{BRAND.address}</span>
            </div>

            <div className="flex items-center gap-3">
              {SOCIAL.map((s) => (
                <a
                  key={s.title}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.title}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#12283F] text-white/70 transition-colors hover:bg-[#12B886] hover:text-[#04140E]"
                >
                  <span className="material-symbols-outlined text-[18px]">{s.icon}</span>
                </a>
              ))}
            </div>
          </div>

          <div className="space-y-4 md:col-span-3">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/40">
              Navigasi
            </h4>
            <div className="flex flex-col gap-2.5">
              <Link href="/" className="text-sm text-white/65 transition-colors hover:text-[#3DDCAB]">
                Beranda
              </Link>
              {NAV_LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="text-sm text-white/65 transition-colors hover:text-[#3DDCAB]"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-4 md:col-span-4">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/40">
              Kontak &amp; Jam Operasional
            </h4>

            <div className="space-y-2.5">
              <a
                href={`tel:+${BRAND.phoneRaw}`}
                className="flex items-center gap-2.5 text-sm text-white/65 transition-colors hover:text-[#3DDCAB]"
              >
                <span className="material-symbols-outlined text-[18px] text-[#12B886]">phone</span>
                {BRAND.phoneDisplay}
              </a>
              <a
                href={`mailto:${BRAND.email}`}
                className="flex items-center gap-2.5 text-sm text-white/65 transition-colors hover:text-[#3DDCAB]"
              >
                <span className="material-symbols-outlined text-[18px] text-[#12B886]">mail</span>
                {BRAND.email}
              </a>
            </div>

            <div className="mt-2 space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              {OPERATING_HOURS.map((h) => (
                <div key={h.label} className="flex items-center justify-between gap-4">
                  <span className="text-[13px] text-white/50">{h.label}</span>
                  <span className="text-[13px] font-medium text-white/85">{h.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 sm:flex-row">
          <span className="text-xs text-white/40">
            © {new Date().getFullYear()} {BRAND.name} — {BRAND.company}. All rights reserved.
          </span>
          <span className="text-xs text-white/30">Serpong Utara, Tangerang Selatan</span>
        </div>
      </div>
    </footer>
  );
}
