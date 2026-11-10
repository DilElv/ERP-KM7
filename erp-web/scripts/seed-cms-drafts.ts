/**
 * Seed CMS drafts from the existing, already-published landing content.
 *
 * Safety rules:
 * - NEVER publishes anything (`published` is untouched).
 * - NEVER overwrites a draft that already has sections.
 * - Never invents testimonials or prices; reviews stay sourced from approved
 *   `Review` rows at request time.
 *
 * Run manually after backup: `npm run cms:seed-drafts`.
 */
import { prisma } from '../src/lib/prisma';
import { cmsDocumentSchema, type CmsDocument, type CmsSection } from '../src/lib/cms/document';
import {
  ABOUT_CARDS,
  FAQS,
  FIELD_CARDS,
  GALLERY,
  HERO,
  HOME_FACILITY_HIGHLIGHTS,
  PAGE_HEADERS,
  SUPPORT_FACILITIES,
} from '../src/lib/landing-data';
import { BRAND, OPERATING_HOURS } from '../src/lib/landing-data';

const id = () => crypto.randomUUID();
const section = (type: CmsSection['type'], config: Record<string, unknown>): CmsSection =>
  ({ id: id(), type, isVisible: true, config } as CmsSection);

const home: CmsDocument = {
  version: 1,
  meta: {
    title: 'KM7 Minisoccer — Arena Minisoccer Serpong',
    description: PAGE_HEADERS['/tentang'].subtitle,
  },
  sections: [
    section('HERO', {
      badge: HERO.badge,
      title: 'Arena Minisoccer',
      highlight: 'Kelas Premium',
      description: HERO.description,
      imageUrl: HERO.image,
      ctaLabel: 'Cek Jadwal & Booking',
      ctaHref: '/jadwal-tarif',
    }),
    section('CARDS', {
      title: 'Fasilitas yang membuat main lebih nyaman',
      description: 'Fasilitas inti KM7 Minisoccer, tanpa klaim atau statistik tambahan.',
      cards: HOME_FACILITY_HIGHLIGHTS.map((card) => ({
        id: id(), isVisible: true, icon: card.icon, title: card.title, body: card.text, href: '', imageUrl: '', altText: '',
      })),
    }),
    section('GALLERY', {
      title: 'Galeri lapangan',
      description: 'Foto lapangan dan suasana malam KM7.',
      items: GALLERY.map((item) => ({
        id: id(), isVisible: true, imageUrl: item.image, altText: `${item.title} KM7 Minisoccer`, caption: `${item.title} · ${item.sub}`,
      })),
    }),
    section('FAQ', {
      title: 'Pertanyaan yang sering diajukan',
      items: FAQS.map((item) => ({ id: id(), isVisible: true, question: item.q, answer: item.a })),
    }),
    section('CTA', {
      title: 'Siap main di KM7?',
      body: 'Cek slot real-time dan lanjutkan booking melalui halaman Paket & Jadwal.',
      buttonLabel: 'Cek Jadwal & Tarif',
      buttonHref: '/jadwal-tarif',
      imageUrl: '',
      altText: '',
    }),
  ],
};

const about: CmsDocument = {
  version: 1,
  meta: { title: PAGE_HEADERS['/tentang'].title, description: PAGE_HEADERS['/tentang'].subtitle },
  sections: [
    section('TEXT', {
      eyebrow: PAGE_HEADERS['/tentang'].eyebrow,
      title: PAGE_HEADERS['/tentang'].title,
      body: PAGE_HEADERS['/tentang'].subtitle,
      align: 'LEFT',
    }),
    section('CARDS', {
      title: 'Standar yang kami jaga',
      description: `Dikelola oleh ${BRAND.company}.`,
      cards: ABOUT_CARDS.map((card) => ({
        id: id(), isVisible: true, icon: card.icon, title: card.title, body: card.text, href: '', imageUrl: '', altText: '',
      })),
    }),
  ],
};

const facilities: CmsDocument = {
  version: 1,
  meta: { title: PAGE_HEADERS['/fasilitas'].title, description: PAGE_HEADERS['/fasilitas'].subtitle },
  sections: [
    section('TEXT', {
      eyebrow: PAGE_HEADERS['/fasilitas'].eyebrow,
      title: PAGE_HEADERS['/fasilitas'].title,
      body: PAGE_HEADERS['/fasilitas'].subtitle,
      align: 'LEFT',
    }),
    section('CARDS', {
      title: 'Lapangan A & B',
      description: 'Spesifikasi dari data lapangan yang sudah ada.',
      cards: FIELD_CARDS.map((field) => ({
        id: id(), isVisible: true, icon: 'stadium', title: field.name, body: `${field.label}: ${field.text} ${field.tags.map((tag) => tag.text).join(' · ')}`, href: '', imageUrl: field.image, altText: `${field.label} KM7 Minisoccer`,
      })),
    }),
    section('CARDS', {
      title: 'Fasilitas pendukung',
      description: 'Fasilitas pemain dan penonton.',
      cards: SUPPORT_FACILITIES.map((item) => ({
        id: id(), isVisible: true, icon: item.icon, title: item.title, body: item.text, href: '', imageUrl: '', altText: '',
      })),
    }),
  ],
};

const location: CmsDocument = {
  version: 1,
  meta: { title: PAGE_HEADERS['/lokasi'].title, description: PAGE_HEADERS['/lokasi'].subtitle },
  sections: [
    section('TEXT', {
      eyebrow: PAGE_HEADERS['/lokasi'].eyebrow,
      title: PAGE_HEADERS['/lokasi'].title,
      body: `${PAGE_HEADERS['/lokasi'].subtitle}\n\nAlamat: ${BRAND.address}\nTelepon/WhatsApp: ${BRAND.phoneDisplay}\n\nJam operasional:\n${OPERATING_HOURS.map((row) => `${row.label}: ${row.value}`).join('\n')}`,
      align: 'LEFT',
    }),
    section('CTA', {
      title: 'Butuh petunjuk arah?',
      body: 'Buka peta Google Maps atau hubungi WhatsApp resmi KM7 untuk bantuan.',
      buttonLabel: 'Buka Google Maps',
      buttonHref: BRAND.mapsEmbed.replace('&output=embed', ''),
      imageUrl: '',
      altText: '',
    }),
  ],
};

const reviews: CmsDocument = {
  version: 1,
  meta: { title: PAGE_HEADERS['/ulasan'].title, description: PAGE_HEADERS['/ulasan'].subtitle },
  sections: [
    section('REVIEWS', {
      eyebrow: PAGE_HEADERS['/ulasan'].eyebrow,
      title: PAGE_HEADERS['/ulasan'].title,
      description: 'Hanya ulasan pelanggan yang sudah disetujui admin yang tampil di halaman ini.',
      ctaLabel: 'Cek Jadwal & Tarif',
      ctaHref: '/jadwal-tarif',
      limit: 24,
    }),
  ],
};

const documents = { home, about, facilities, location, reviews };

async function main() {
  let created = 0;
  let filled = 0;
  let skipped = 0;
  for (const [key, candidate] of Object.entries(documents)) {
    const draft = cmsDocumentSchema.parse(candidate);
    const existing = await prisma.cmsPage.findUnique({ where: { key }, select: { id: true, draft: true, title: true } });
    if (!existing) {
      await prisma.cmsPage.create({ data: { key, title: draft.meta.title || key, draft, status: 'DRAFT', createdBy: 'cms-draft-seed' } });
      created += 1;
      continue;
    }
    const current = cmsDocumentSchema.safeParse(existing.draft);
    if (current.success && current.data.sections.length > 0) {
      skipped += 1;
      continue;
    }
    await prisma.cmsPage.update({ where: { id: existing.id }, data: { draft } });
    filled += 1;
  }
  console.log(`CMS draft seed selesai: ${created} dibuat, ${filled} diisi, ${skipped} dilewati (sudah berisi). Tidak ada konten yang dipublish.`);
}

main().catch((error) => {
  console.error('CMS draft seed gagal:', error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
