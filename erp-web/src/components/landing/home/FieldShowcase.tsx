'use client';

import Link from 'next/link';
import { FIELD_CARDS } from '@/lib/landing-data';
import { isSafeCmsUrl } from '@/lib/cms/url';
import { Reveal } from '../Reveal';

export interface FieldShowcaseItem {
  label: string;
  name: string;
  tag: string;
  text: string;
  image: string;
  href: string;
  altText?: string;
}

const DEFAULT_FIELDS: FieldShowcaseItem[] = [
  {
    label: FIELD_CARDS[0].label,
    name: FIELD_CARDS[0].name,
    tag: '25×15m · Format 7v7',
    text: FIELD_CARDS[0].text,
    image: FIELD_CARDS[0].image,
    href: '/jadwal-tarif?field=A#booking-form',
    altText: 'Lapangan A KM7 Minisoccer',
  },
  {
    label: FIELD_CARDS[1].label,
    name: FIELD_CARDS[1].name,
    tag: '20×13m · 5v5 / 6v6',
    text: FIELD_CARDS[1].text,
    image: FIELD_CARDS[1].image,
    href: '/jadwal-tarif?field=B#booking-form',
    altText: 'Lapangan B KM7 Minisoccer',
  },
];

function FieldLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  if (!isSafeCmsUrl(href)) return <span className={className}>{children}</span>;
  return <Link href={href} className={className}>{children}</Link>;
}

/** Pilihan lapangan dengan komposisi editorial: lapangan pertama sebagai feature. */
export function FieldShowcase({
  items = DEFAULT_FIELDS,
  eyebrow = 'Pilih Lapangan',
  title = 'Sesuaikan arena dengan ritme permainanmu.',
  description = 'Dua ukuran lapangan untuk format pertandingan yang berbeda. Pilih waktu main, lalu cek slot yang tersedia.',
}: {
  items?: FieldShowcaseItem[];
  eyebrow?: string;
  title?: string;
  description?: string;
}) {
  const visible = items.filter((item) => item.name || item.label);
  if (!visible.length) return null;
  const [fieldA, ...rest] = visible;

  return (
    <section id="lapangan" className="scroll-mt-20 bg-[#F8F7F2] py-16 md:py-28">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <Reveal className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#367440]">{eyebrow}</p>
            <h2 className="mt-4 text-[40px] font-extrabold leading-[0.98] tracking-[-0.055em] text-[#202A21] sm:text-[58px]">{title}</h2>
          </div>
          <p className="max-w-sm text-[15px] leading-relaxed text-[#667066]">{description}</p>
        </Reveal>

        <div className={`mt-10 grid gap-4 lg:grid-cols-12 lg:gap-5`}>
          <Reveal className={rest.length ? 'lg:col-span-8' : 'lg:col-span-12'} delay={0.06}>
            <article className="group relative min-h-[480px] overflow-hidden rounded-[30px] bg-[#102014] p-6 text-white sm:min-h-[560px] sm:p-9">
              {fieldA.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fieldA.image} alt={fieldA.altText || fieldA.label} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-90 transition duration-700 group-hover:scale-[1.035]" />
              ) : <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(180,232,132,0.18),transparent_45%),linear-gradient(135deg,#173D27,#0B2115)]" />}
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,21,13,0.18)_0%,rgba(8,21,13,0.5)_45%,rgba(8,21,13,0.92)_100%)] sm:bg-[linear-gradient(90deg,rgba(8,21,13,0.88)_0%,rgba(8,21,13,0.5)_52%,rgba(8,21,13,0.12)_100%)]" />
              <div className="relative flex h-full min-h-[432px] flex-col justify-between sm:min-h-[488px]">
                <span className="w-fit rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] backdrop-blur-sm">{fieldA.label}</span>
                <div className="max-w-md">
                  <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#B4E884]">{fieldA.tag}</p>
                  <h3 className="mt-3 text-[34px] font-extrabold leading-[1.02] tracking-[-0.045em] sm:text-[48px]">{fieldA.name}</h3>
                  <p className="mt-4 text-[14px] leading-relaxed text-white/78 sm:text-[15px]">{fieldA.text}</p>
                  <FieldLink href={fieldA.href} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#B4E884] px-5 py-3 text-sm font-extrabold text-[#183D23] transition hover:-translate-y-0.5 hover:bg-[#C7F39E] focus:outline-none focus:ring-4 focus:ring-[#B4E884]/30">
                    Cek {fieldA.label} <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
                  </FieldLink>
                </div>
              </div>
            </article>
          </Reveal>

          {rest.length > 0 && (
            <div className="grid gap-4 lg:col-span-4">
              {rest.map((field, index) => (
                <Reveal key={`${field.label}-${index}`} delay={0.13 + index * 0.04}>
                  <article className="group flex h-full min-h-[260px] flex-col overflow-hidden rounded-[30px] border border-[#DDE5DA] bg-white">
                    <div className="relative h-40 overflow-hidden bg-[linear-gradient(135deg,#EAF7F1,#CFEADB)]">
                      {field.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={field.image} alt={field.altText || field.label} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.035]" />
                      ) : <div className="h-full w-full bg-[radial-gradient(circle_at_70%_20%,rgba(180,232,132,0.22),transparent_50%),linear-gradient(135deg,#EAF7F1,#CFEADB)]" />}
                      <span className="absolute left-4 top-4 rounded-full bg-[#F8F7F2]/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-[#367440]">{field.label}</span>
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#367440]">{field.tag}</p>
                      <h3 className="mt-3 text-[27px] font-extrabold leading-[1.05] tracking-[-0.04em] text-[#202A21]">{field.name}</h3>
                      <p className="mt-3 flex-1 text-[14px] leading-relaxed text-[#667066]">{field.text}</p>
                      <FieldLink href={field.href} className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-extrabold text-[#367440] transition hover:text-[#1D5426] focus:outline-none focus:ring-4 focus:ring-[#367440]/15">
                        Cek {field.label} <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
                      </FieldLink>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
