import { cmsDocumentSchema, type CmsDocument, type CmsSection } from './document';
import { defaultHomeDocument } from './default-home';
import { FIELD_CARDS } from '@/lib/landing-data';

/** Bersihkan copy lama: hapus penyebutan "libur" dari konten publik. */
export function cleanLandingText(value: string) {
  return value
    .replace(/\s*,?\s*dan hari libur nasional/gi, '')
    .replace(/\s*hari libur nasional/gi, '')
    .replace(/\blibur\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Samakan ukuran lapangan yang salah ketik di media/CMS lama. */
export function cleanLandingDimension(value: string) {
  return value
    .replace(/\b53\s*[x×]\s*27\s*m\b/gi, '25×15m')
    .replace(/\b53\s*[x×]\s*27\b/gi, '25×15')
    .replace(/\s*·\s*$/g, '')
    .trim();
}

function upgradeHero(section: CmsSection, mediaUrl: string): CmsSection {
  if (section.type !== 'HERO') return section;
  const config = { ...section.config };
  if (!config.badge || /Standar Rumput Pro/i.test(config.badge)) config.badge = 'KM7 MINISOCCER · SERPONG';
  if (!config.title || /^Arena Minisoccer$/i.test(config.title.trim())) config.title = 'More than';
  if (!config.highlight || /^Kelas Premium$/i.test(config.highlight.trim())) config.highlight = 'a game.';
  if (!config.description || /^Dikelola oleh PT Manasya/i.test(config.description.trim())) {
    config.description = 'Main lebih nyaman di arena minisoccer KM7. Pilih lapangan, tentukan waktumu, dan booking slot secara langsung.';
  }
  if (!config.imageUrl || /images\.unsplash\.com/i.test(config.imageUrl)) config.imageUrl = mediaUrl;
  if (!config.ctaLabel || /Cek Jadwal/i.test(config.ctaLabel)) config.ctaLabel = 'Booking lapangan';
  if (!config.ctaHref || config.ctaHref === '/jadwal-tarif') config.ctaHref = '/#cek-jadwal';
  config.description = cleanLandingText(config.description);
  return { ...section, config };
}

function upgradeCards(section: CmsSection, mediaUrl: string, fallbackCards: CmsSection | undefined): CmsSection {
  if (section.type !== 'CARDS') return section;
  const config = { ...section.config };
  const isOldGeneric = config.cards.some((card) => /Rumput FIFA|Lampu Stadion|Parkir Luas/i.test(card.title));
  if ((isOldGeneric || !config.cards.length) && fallbackCards?.type === 'CARDS') {
    return {
      ...section,
      config: {
        ...fallbackCards.config,
        cards: fallbackCards.config.cards.map((card, index) => ({
          ...card,
          imageUrl: index === 0 ? mediaUrl : card.imageUrl,
          altText: cleanLandingDimension(cleanLandingText(card.altText || '')),
        })),
      },
    };
  }

  config.title = cleanLandingText(config.title);
  config.description = cleanLandingText(config.description);
  config.cards = config.cards.map((card) => {
    const next = { ...card, body: cleanLandingText(card.body), altText: cleanLandingDimension(cleanLandingText(card.altText || '')) };
    if (!next.imageUrl && /^Lapangan A$/i.test(next.title.trim())) next.imageUrl = mediaUrl;
    if (!next.imageUrl && /^Lapangan B$/i.test(next.title.trim())) next.imageUrl = FIELD_CARDS[1].image;
    return next;
  });
  return { ...section, config };
}

function upgradeFields(section: CmsSection, mediaUrl: string): CmsSection {
  if (section.type !== 'FIELDS') return section;
  const config = { ...section.config };
  config.items = config.items.map((item, index) => {
    const next = { ...item };
    if (index === 0 && (!next.imageUrl || /images\.unsplash\.com/i.test(next.imageUrl))) next.imageUrl = mediaUrl;
    next.altText = cleanLandingDimension(cleanLandingText(next.altText || ''));
    return next;
  });
  return { ...section, config };
}

function upgradeGallery(section: CmsSection, mediaUrl: string, fallbackGallery: CmsSection | undefined): CmsSection {
  if (section.type !== 'GALLERY') return section;
  const config = { ...section.config };
  if (!config.items.length && fallbackGallery?.type === 'GALLERY') {
    return { ...section, config: { ...fallbackGallery.config, items: fallbackGallery.config.items } };
  }
  const pool = Array.from(new Set([mediaUrl, '/background.jpg'].filter(Boolean)));
  let cursor = 0;
  config.items = config.items.map((item) => {
    const next = { ...item };
    if (!next.imageUrl) next.imageUrl = cursor === 0 ? pool[0] : pool[cursor] || '';
    cursor += 1;
    if (/images\.unsplash\.com/i.test(next.imageUrl) && /malam|lampu stadion/i.test(`${next.caption} ${next.altText}`)) {
      next.imageUrl = '/background.jpg';
    }
    next.altText = cleanLandingDimension(cleanLandingText(next.altText || ''));
    next.caption = cleanLandingDimension(cleanLandingText(next.caption || ''));
    return next;
  });
  return { ...section, config };
}

function upgradeFaq(section: CmsSection): CmsSection {
  if (section.type !== 'FAQ') return section;
  return {
    ...section,
    config: {
      ...section.config,
      title: cleanLandingText(section.config.title),
      items: section.config.items.map((item) => ({
        ...item,
        question: cleanLandingText(item.question),
        answer: cleanLandingText(item.answer),
      })),
    },
  };
}

function upgradeCta(section: CmsSection): CmsSection {
  if (section.type !== 'CTA') return section;
  return {
    ...section,
    config: {
      ...section.config,
      title: cleanLandingText(section.config.title),
      body: cleanLandingText(section.config.body),
      buttonLabel: cleanLandingText(section.config.buttonLabel),
      altText: cleanLandingText(section.config.altText || ''),
    },
  };
}

function upgradeSection(section: CmsSection, mediaUrl: string, defaults: Map<string, CmsSection>): CmsSection {
  switch (section.type) {
    case 'HERO': return upgradeHero(section, mediaUrl);
    case 'FIELDS': return upgradeFields(section, mediaUrl);
    case 'CARDS': return upgradeCards(section, mediaUrl, defaults.get('CARDS'));
    case 'GALLERY': return upgradeGallery(section, mediaUrl, defaults.get('GALLERY'));
    case 'FAQ': return upgradeFaq(section);
    case 'CTA': return upgradeCta(section);
    default: return section;
  }
}

/**
 * Tambahkan section landing yang belum ada, urutkan sesuai alur desain, dan
 * perbarui konten default lama. Section custom yang tidak dikenal tetap
 * dipertahankan di bagian akhir.
 */
export function upgradeHomeDocument(document: CmsDocument, mediaUrl = '/background.jpg'): CmsDocument {
  const defaults = defaultHomeDocument();
  const defaultByType = new Map(defaults.sections.map((section) => [section.type, section]));
  const grouped = new Map<CmsSection['type'], CmsSection[]>();
  for (const section of document.sections) {
    const list = grouped.get(section.type) || [];
    list.push(section);
    grouped.set(section.type, list);
  }

  const order: CmsSection['type'][] = ['HERO', 'FEATURES', 'FIELDS', 'STEPS', 'CARDS', 'GALLERY', 'FAQ', 'MAP', 'CTA'];
  const sections: CmsSection[] = [];
  for (const type of order) {
    const existing = grouped.get(type);
    if (existing?.length) {
      sections.push(...existing.map((section) => upgradeSection(section, mediaUrl, defaultByType)));
    } else {
      const fallback = defaultByType.get(type);
      if (fallback) sections.push(upgradeSection(structuredClone(fallback), mediaUrl, defaultByType));
    }
  }
  for (const [type, list] of grouped) {
    if (!order.includes(type)) sections.push(...list);
  }

  return cmsDocumentSchema.parse({
    ...document,
    meta: {
      title: document.meta.title || defaults.meta.title,
      description: cleanLandingText(document.meta.description || defaults.meta.description),
    },
    sections,
  });
}
