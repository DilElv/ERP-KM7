import Link from 'next/link';
import { CONTACT_WA, HERO_FACTS } from '@/lib/landing-data';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

/**
 * Section "Review Komunitas".
 *
 * PRD v2 §4: statistik dan testimoni harus berasal dari data valid.
 * Karena belum ada ulasan terverifikasi di database, halaman ini hanya
 * menampilkan fakta arena + status kosong yang jujur (bukan testimoni
 * atau rating contoh).
 */
export function Reviews() {
  return (
    <section id="review-komunitas" className="w-full bg-[#F6F8F7] py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <Reveal>
          <SectionHeading
            tone="light"
            icon="reviews"
            eyebrow="Review Komunitas"
            title={
              <>
                Ulasan <span className="text-[#0B8A66]">Terverifikasi</span> untuk KM7
              </>
            }
            sub="Kami hanya menampilkan ulasan yang benar-benar dikirim dan diverifikasi admin — tidak ada rating atau testimoni contoh."
          />
        </Reveal>

        {/* Fakta arena (bukan statistik karangan) */}
        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {HERO_FACTS.map((f, i) => (
            <Reveal key={f.label} delay={i * 0.06}>
              <div className="flex items-center gap-3 rounded-2xl border border-[#E4EBF2] bg-white p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F7F1] text-[#0B8A66]">
                  <span className="material-symbols-outlined text-[20px]">{f.icon}</span>
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0A1A2F]">{f.label}</p>
                  <p className="text-xs text-[#5C6B7F]">{f.sub}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        {/* Empty state jujur */}
        <div className="mt-8 rounded-[28px] border border-dashed border-[#C9D6E3] bg-white p-8 text-center sm:p-12">
          <span className="material-symbols-outlined text-[40px] leading-none text-[#0B8A66]">
            rate_review
          </span>
          <h3 className="mt-3 text-lg font-bold text-[#0A1A2F]">Belum ada ulasan terverifikasi</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#5C6B7F]">
            Ulasan pelanggan akan tampil di sini setelah dikirim dan disetujui admin. Sampai saat
            itu, silakan cek jadwal, fasilitas, atau tanya langsung ke admin.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/jadwal-tarif"
              className="inline-flex items-center gap-2 rounded-full bg-[#0B8A66] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#096F53]"
            >
              <span className="material-symbols-outlined text-[18px]">event_available</span>
              Cek Jadwal &amp; Tarif
            </Link>
            <a
              href={CONTACT_WA}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#DCE5EE] bg-white px-5 py-3 text-sm font-semibold text-[#0A1A2F] transition-colors hover:border-[#0B8A66]/40 hover:text-[#0B8A66]"
            >
              <span className="material-symbols-outlined text-[18px] text-[#0B8A66]">chat</span>
              Tanya Admin
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
