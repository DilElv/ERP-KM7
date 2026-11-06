import type { ReactNode } from 'react';

interface SectionHeadingProps {
  icon: string;
  eyebrow: string;
  title: ReactNode;
  sub?: ReactNode;
  center?: boolean;
  /** `light` untuk latar putih (default), `dark` untuk latar navy. */
  tone?: 'dark' | 'light';
}

/**
 * Judul section seragam (eyebrow + heading + subjudul).
 *
 * Tema publik sekarang putih dominan, jadi default-nya `light`.
 */
export function SectionHeading({
  icon,
  eyebrow,
  title,
  sub,
  center,
  tone = 'light',
}: SectionHeadingProps) {
  const isLight = tone === 'light';

  return (
    <div className={`max-w-3xl ${center ? 'mx-auto text-center' : ''}`}>
      <span
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] ${
          isLight
            ? 'border-[#12B886]/25 bg-[#E8F7F1] text-[#0B7A5C]'
            : 'border-[#12B886]/30 bg-[#12B886]/10 text-[#3DDCAB]'
        }`}
      >
        <span className="material-symbols-outlined text-[15px] leading-none">{icon}</span>
        <span>{eyebrow}</span>
      </span>

      <h2
        className={`mt-5 text-[30px] font-extrabold leading-[1.12] tracking-tight sm:text-4xl ${
          isLight ? 'text-[#0A1A2F]' : 'text-white'
        }`}
      >
        {title}
      </h2>

      {sub && (
        <p
          className={`mt-4 text-[15px] leading-relaxed ${
            isLight ? 'text-[#5C6B7F]' : 'text-white/65'
          }`}
        >
          {sub}
        </p>
      )}
    </div>
  );
}
