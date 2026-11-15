/**
 * Ganti foto stok landing dengan media KM7 yang tersedia.
 *
 * - FIELDS Lapangan B dan kartu Lapangan B memakai foto malam KM7 `/background.jpg`.
 * - Kartu Ruang Ganti/Musholla tidak memakai foto stok; tampil dengan gradient + ikon
 *   sampai admin mengunggah foto asli.
 * - Item galeri "Lapangan B" disembunyikan sampai foto Lapangan B asli diunggah.
 *
 * Jalankan setelah backup:
 *   npx tsx scripts/patch-home-media.ts --publish
 */
import { CmsPageStatus } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import { cmsDocumentSchema, type CmsDocument } from '../src/lib/cms/document';

const publish = process.argv.includes('--publish');
const NOTE = 'Ganti foto stok Lapangan B/fasilitas dengan foto KM7; sembunyikan galeri Lapangan B sampai foto asli diunggah.';

function patchDocument(document: CmsDocument): CmsDocument {
  const sections = document.sections.map((section) => {
    if (section.type === 'FIELDS') {
      const items = section.config.items.map((item, index) => {
        if (index === 1 || /serbaguna|lapangan\s*b/i.test(item.name)) {
          return { ...item, imageUrl: '/background.jpg' };
        }
        return item;
      });
      return { ...section, config: { ...section.config, items } };
    }

    if (section.type === 'CARDS') {
      const cards = section.config.cards.map((card) => {
        if (/^lapangan\s*b$/i.test(card.title.trim())) {
          return { ...card, imageUrl: '/background.jpg' };
        }
        if (/^(ruang ganti|musholla)$/i.test(card.title.trim())) {
          return { ...card, imageUrl: '', altText: '' };
        }
        return card;
      });
      return { ...section, config: { ...section.config, cards } };
    }

    if (section.type === 'GALLERY') {
      const items = section.config.items.map((item) => {
        const isFieldB = /lapangan\s*b/i.test(`${item.caption} ${item.altText}`);
        return isFieldB ? { ...item, isVisible: false } : item;
      });
      return { ...section, config: { ...section.config, items } };
    }

    return section;
  });

  return cmsDocumentSchema.parse({ ...document, sections });
}

function isAlreadyPatched(document: CmsDocument) {
  const fields = document.sections.find((section) => section.type === 'FIELDS');
  const cards = document.sections.find((section) => section.type === 'CARDS');
  const gallery = document.sections.find((section) => section.type === 'GALLERY');
  if (fields?.type !== 'FIELDS' || cards?.type !== 'CARDS' || gallery?.type !== 'GALLERY') return false;

  const fieldB = fields.config.items[1];
  const cardB = cards.config.cards.find((card) => /^lapangan\s*b$/i.test(card.title.trim()));
  const support = cards.config.cards.filter((card) => /^(ruang ganti|musholla)$/i.test(card.title.trim()));
  const galleryB = gallery.config.items.find((item) => /lapangan\s*b/i.test(`${item.caption} ${item.altText}`));

  return (
    fieldB?.imageUrl === '/background.jpg' &&
    cardB?.imageUrl === '/background.jpg' &&
    support.length > 0 &&
    support.every((card) => !card.imageUrl && !card.altText) &&
    galleryB?.isVisible === false
  );
}

async function main() {
  const page = await prisma.cmsPage.findUnique({ where: { key: 'home' } });
  if (!page) throw new Error('Halaman CMS home tidak ditemukan.');

  const currentDraft = cmsDocumentSchema.parse(page.draft);
  const currentPublished = page.published ? cmsDocumentSchema.parse(page.published) : null;

  if (isAlreadyPatched(currentPublished ?? currentDraft) && isAlreadyPatched(currentDraft)) {
    console.log('Media landing sudah memakai patch terbaru. Tidak ada perubahan.');
    return;
  }

  const draft = patchDocument(currentDraft);
  const published = currentPublished ? patchDocument(currentPublished) : draft;

  const latestRevision = await prisma.cmsRevision.aggregate({ where: { pageId: page.id }, _max: { version: true } });
  const nextVersion = (latestRevision._max.version || 0) + 1;

  await prisma.$transaction(async (tx) => {
    await tx.cmsPage.update({
      where: { id: page.id },
      data: {
        title: published.meta.title || page.title,
        draft,
        ...(publish ? {
          published,
          status: CmsPageStatus.PUBLISHED,
          publishedAt: new Date(),
          publishedBy: 'cms-media-patch',
        } : {}),
      },
    });

    if (publish) {
      await tx.cmsRevision.upsert({
        where: { pageId_version: { pageId: page.id, version: nextVersion } },
        update: { snapshot: published, note: NOTE },
        create: {
          pageId: page.id,
          version: nextVersion,
          snapshot: published,
          note: NOTE,
          publishedBy: 'cms-media-patch',
        },
      });
    }
  });

  const fieldsSection = published.sections.find((section) => section.type === 'FIELDS');
  const cardsSection = published.sections.find((section) => section.type === 'CARDS');
  const gallerySection = published.sections.find((section) => section.type === 'GALLERY');
  const fieldB = fieldsSection?.type === 'FIELDS' ? fieldsSection.config.items[1] : undefined;
  const cards = cardsSection?.type === 'CARDS' ? cardsSection.config.cards : [];
  const gallery = gallerySection?.type === 'GALLERY' ? gallerySection.config.items : [];
  console.log(`CMS home diperbarui ke revisi ${nextVersion}${publish ? ' dan dipublikasikan' : ' (draft)'}.`);
  console.log(`FIELDS Lapangan B: ${fieldB?.imageUrl || '-'}`);
  console.log(`CARDS: ${cards.map((card) => `${card.title}=${card.imageUrl || 'gradient'}`).join(' | ')}`);
  console.log(`GALLERY: ${gallery.map((item) => `${item.caption || item.altText || 'foto'}=${item.isVisible ? 'tampil' : 'disembunyikan'}`).join(' | ')}`);
}

main().catch((error) => {
  console.error('Patch media landing gagal:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
