/**
 * Upgrade konten CMS `home` ke struktur landing terbaru.
 *
 * Aman dijalankan berulang: section yang sudah ada dipertahankan, section baru
 * hanya ditambahkan jika belum ada, dan media "Lapangan A" yang diunggah admin
 * dipakai untuk hero/kartu/galeri yang masih kosong.
 *
 * Jalankan setelah backup:
 *   npx tsx scripts/upgrade-home-cms.ts --publish
 */
import { CmsPageStatus } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import { cmsDocumentSchema } from '../src/lib/cms/document';
import { defaultHomeDocument } from '../src/lib/cms/default-home';
import { upgradeHomeDocument } from '../src/lib/cms/upgrade-home';

const publish = process.argv.includes('--publish');

async function main() {
  const media = await prisma.cmsMediaAsset.findFirst({
    where: {
      OR: [
        { title: { contains: 'Lapangan A', mode: 'insensitive' } },
        { altText: { contains: 'Lapangan', mode: 'insensitive' } },
      ],
    },
    orderBy: { createdAt: 'desc' },
  });
  const mediaUrl = media?.url || '/background.jpg';

  if (media) {
    const alt = media.altText?.trim() || '';
    const altIsJustDimensions = !alt || /53\s*[x×]\s*27/i.test(alt) || /^\s*\d+\s*[x×]\s*\d+\s*m?\s*$/i.test(alt);
    await prisma.cmsMediaAsset.update({
      where: { id: media.id },
      data: {
        altText: altIsJustDimensions ? 'Lapangan A KM7 Minisoccer · 25×15m' : media.altText,
        caption: media.caption?.trim() || 'Lapangan A · 25×15m',
      },
    });
  }

  const page = await prisma.cmsPage.findUnique({ where: { key: 'home' } });
  if (!page) {
    const document = upgradeHomeDocument(defaultHomeDocument(), mediaUrl);
    await prisma.cmsPage.create({
      data: {
        key: 'home',
        title: document.meta.title || 'Home',
        draft: document,
        published: publish ? document : undefined,
        status: publish ? CmsPageStatus.PUBLISHED : CmsPageStatus.DRAFT,
        publishedAt: publish ? new Date() : undefined,
        publishedBy: publish ? 'cms-landing-upgrade' : undefined,
        createdBy: 'cms-landing-upgrade',
      },
    });
    console.log(`CMS home dibuat dengan ${document.sections.length} section${publish ? ' dan dipublikasikan' : ''}. Media: ${mediaUrl}`);
    return;
  }

  const currentDraft = cmsDocumentSchema.parse(page.draft);
  const currentPublished = page.published ? cmsDocumentSchema.parse(page.published) : null;
  const latestRevision = await prisma.cmsRevision.aggregate({ where: { pageId: page.id }, _max: { version: true } });
  const draft = upgradeHomeDocument(currentDraft, mediaUrl);
  const published = currentPublished ? upgradeHomeDocument(currentPublished, mediaUrl) : draft;
  const nextVersion = Math.max(
    currentDraft.version || 1,
    currentPublished?.version || 1,
    latestRevision._max.version || 0,
  ) + 1;
  draft.version = nextVersion;
  published.version = nextVersion;

  await prisma.$transaction(async (tx) => {
    await tx.cmsPage.update({
      where: { id: page.id },
      data: {
        title: draft.meta.title || page.title,
        draft,
        ...(publish ? {
          published,
          status: CmsPageStatus.PUBLISHED,
          publishedAt: new Date(),
          publishedBy: 'cms-landing-upgrade',
        } : {}),
      },
    });
    if (publish) {
      await tx.cmsRevision.upsert({
        where: { pageId_version: { pageId: page.id, version: nextVersion } },
        update: { snapshot: published, note: 'Upgrade landing: section keunggulan, lapangan, cara booking, peta, dan media.' },
        create: {
          pageId: page.id,
          version: nextVersion,
          snapshot: published,
          note: 'Upgrade landing: section keunggulan, lapangan, cara booking, peta, dan media.',
          publishedBy: 'cms-landing-upgrade',
        },
      });
    }
  });

  console.log(`CMS home diperbarui ke versi ${nextVersion}: ${draft.sections.length} section.`);
  console.log(`Media utama: ${mediaUrl}`);
  console.log(publish ? 'Draft dan published sudah diperbarui.' : 'Hanya draft yang diperbarui. Jalankan dengan --publish untuk menerbitkan.');
}

main().catch((error) => {
  console.error('Upgrade CMS home gagal:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
