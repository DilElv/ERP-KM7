import test from 'node:test';
import assert from 'node:assert/strict';
import { cmsDocumentSchema, emptyCmsDocument, googleMapsEmbedUrl } from '../src/lib/cms/document';
import { defaultHomeDocument } from '../src/lib/cms/default-home';
import { upgradeHomeDocument } from '../src/lib/cms/upgrade-home';
import { duplicateSection, moveItem, sectionTemplate } from '../src/lib/cms/editor';
import { isSafeCmsUrl } from '../src/lib/cms/url';
import { contentUsesMedia, mediaRegistrationSchema } from '../src/lib/cms/media';
import { globalCmsSchema } from '../src/lib/cms/global';
import { hasValidFavicon, hasValidVideoSignature, MAX_FAVICON_BYTES } from '../src/lib/storage';

test('CMS links reject protocol confusion and unsafe schemes', () => {
  for (const url of ['javascript:alert(1)', '//evil.example', '/\\evil.example', 'http://example.com', 'https://user:pass@example.com', '/\nevil', 'data:text/html,abc', 'https://']) assert.equal(isSafeCmsUrl(url), false, url);
  for (const url of ['/tentang', '/jadwal-tarif?date=2026-11-10', 'https://example.com/path#section']) assert.equal(isSafeCmsUrl(url), true, url);
});

test('all section templates and backward-compatible item visibility validate', () => {
  const document = emptyCmsDocument();
  document.sections = ['HERO', 'TEXT', 'FEATURES', 'FIELDS', 'STEPS', 'CARDS', 'GALLERY', 'FAQ', 'CTA', 'REVIEWS', 'VIDEO', 'MAP'].map(type => sectionTemplate(type as Parameters<typeof sectionTemplate>[0]));
  assert.equal(cmsDocumentSchema.safeParse(document).success, true);
  const legacy = JSON.parse(JSON.stringify(document));
  const cardsIndex = legacy.sections.findIndex((section: { type: string }) => section.type === 'CARDS');
  delete legacy.sections[cardsIndex].config.cards[0].isVisible;
  const parsed = cmsDocumentSchema.parse(legacy);
  const parsedCards = parsed.sections[cardsIndex];
  assert.equal(parsedCards.type === 'CARDS' && parsedCards.config.cards[0].isVisible, true);
});

test('video and map sections reject unsafe embeds and keep empty templates valid', () => {
  const video = sectionTemplate('VIDEO');
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [video] }).success, true);
  if (video.type !== 'VIDEO') throw Error('Expected video');
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [{ ...video, config: { ...video.config, videoUrl: 'javascript:alert(1)' } }] }).success, false);

  const map = sectionTemplate('MAP');
  if (map.type !== 'MAP') throw Error('Expected map');
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [map] }).success, true);
  for (const embedUrl of ['https://evil.example/maps/embed', 'https://www.google.com.evil.example/maps/embed', 'http://www.google.com/maps/embed?pb=x', 'https://www.google.com/not-maps']) {
    assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [{ ...map, config: { ...map.config, embedUrl } }] }).success, false, embedUrl);
  }
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [{ ...map, config: { ...map.config, embedUrl: 'https://www.google.com/maps/embed?pb=abc' } }] }).success, true);
  assert.match(googleMapsEmbedUrl({ address: 'KM7 Arena & Jakarta' }), /^https:\/\/www\.google\.com\/maps\?q=KM7%20Arena%20%26%20Jakarta&output=embed$/);
});

test('CMS validates limits, duplicate IDs, and rejects arbitrary section types', () => {
  const section = sectionTemplate('TEXT');
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [section, section] }).success, false);
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [{ ...section, type: 'HTML', config: { html: '<script />' } }] }).success, false);
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), meta: { title: 'x'.repeat(121), description: '' } }).success, false);
});

test('duplicate and reorder preserve source draft and regenerate nested IDs', () => {
  const original = sectionTemplate('CARDS');
  const published = structuredClone(original);
  const duplicate = duplicateSection(original);
  assert.notEqual(duplicate.id, original.id);
  if (duplicate.type !== 'CARDS' || original.type !== 'CARDS') throw Error('Expected cards');
  assert.notEqual(duplicate.config.cards[0].id, original.config.cards[0].id);
  duplicate.config.cards[0].title = 'Edited';
  assert.deepEqual(original, published);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(moveItem(['a', 'b'], -1, 0), ['a', 'b']);
});

test('media usage detects nested draft/published references exactly', () => {
  const url = '/uploads/landing/a.webp';
  assert.equal(contentUsesMedia({ draft: { sections: [{ config: { imageUrl: url } }] } }, url), true);
  assert.equal(contentUsesMedia({ published: { meta: { imageUrl: url } } }, url), true);
  assert.equal(contentUsesMedia({ published: null, draft: { imageUrl: `${url}.other` } }, url), false);
});

test('media registration validates MIME, size and safe URLs', () => {
  const valid = { url: '/uploads/landing/a.webp', mimeType: 'image/webp', sizeBytes: 100 };
  assert.equal(mediaRegistrationSchema.safeParse(valid).success, true);
  for (const patch of [{ mimeType: 'image/svg+xml' }, { sizeBytes: 0 }, { sizeBytes: 6 * 1024 * 1024 }, { url: '//external.test/a' }]) assert.equal(mediaRegistrationSchema.safeParse({ ...valid, ...patch }).success, false);
  const video = { url: '/uploads/landing/a.mp4', mimeType: 'video/mp4', sizeBytes: 6 * 1024 * 1024 };
  assert.equal(mediaRegistrationSchema.safeParse(video).success, true);
  assert.equal(mediaRegistrationSchema.safeParse({ ...video, sizeBytes: 21 * 1024 * 1024 }).success, false);
});

test('global settings validate navigation, phone and email without requiring fallback values', () => {
  assert.equal(globalCmsSchema.safeParse({}).success, true);
  for (const data of [{ header: [{ label: 'Bad', href: '//example.com' }] }, { footer: [{ label: '', href: '/' }] }, { email: 'invalid' }, { phone: 'javascript:alert(1)' }]) assert.equal(globalCmsSchema.safeParse(data).success, false);
  assert.equal(globalCmsSchema.safeParse({ brandName: 'KM7', header: [{ label: 'Jadwal', href: '/jadwal-tarif' }], phone: '+62 877-8001-9997' }).success, true);
});

test('review section controls are validated and capped without embedding reviews', () => {
  const section = sectionTemplate('REVIEWS');
  if (section.type !== 'REVIEWS') throw Error('Expected reviews section');
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [section] }).success, true);
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [{ ...section, config: { ...section.config, limit: 0 } }] }).success, false);
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [{ ...section, config: { ...section.config, limit: 49 } }] }).success, false);
  assert.equal(cmsDocumentSchema.safeParse({ ...emptyCmsDocument(), sections: [{ ...section, config: { ...section.config, limit: 12 } }] }).success, true);
});

test('favicon validation accepts ICO/PNG/SVG and rejects script-bearing or oversized assets', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ico = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00]);
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>');
  assert.equal(hasValidFavicon(png, 'image/png'), true);
  assert.equal(hasValidFavicon(ico, 'image/x-icon'), true);
  assert.equal(hasValidFavicon(svg, 'image/svg+xml'), true);
  assert.equal(hasValidFavicon(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'image/svg+xml'), false);
  assert.equal(hasValidFavicon(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), 'image/svg+xml'), false);
  assert.equal(hasValidFavicon(Buffer.from('<svg href="javascript:alert(1)"/>'), 'image/svg+xml'), false);
  assert.equal(hasValidFavicon(Buffer.concat([svg, Buffer.alloc(MAX_FAVICON_BYTES)]), 'image/svg+xml'), false);
  assert.equal(hasValidFavicon(Buffer.from('not-an-icon'), 'image/png'), false);
});

test('video signatures accept MP4/WebM containers and reject disguised files', () => {
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(8)]);
  const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02]);
  assert.equal(hasValidVideoSignature(mp4, 'video/mp4'), true);
  assert.equal(hasValidVideoSignature(webm, 'video/webm'), true);
  assert.equal(hasValidVideoSignature(Buffer.from('<script>alert(1)</script>'), 'video/mp4'), false);
  assert.equal(hasValidVideoSignature(Buffer.from('RIFF....WEBP'), 'video/webm'), false);
});

test('landing upgrade fills missing sections, connects media, and removes libur wording', () => {
  const base = defaultHomeDocument();
  const partial = {
    ...base,
    sections: base.sections.filter((section) => ['HERO', 'CARDS', 'GALLERY', 'FAQ', 'CTA'].includes(section.type)),
  };
  const hero = partial.sections.find((section) => section.type === 'HERO');
  if (!hero || hero.type !== 'HERO') throw Error('Expected hero');
  hero.config.title = 'Arena Minisoccer';
  hero.config.highlight = 'Kelas Premium';
  hero.config.imageUrl = 'https://images.unsplash.com/photo-old';
  const gallery = partial.sections.find((section) => section.type === 'GALLERY');
  if (!gallery || gallery.type !== 'GALLERY') throw Error('Expected gallery');
  gallery.config.items[0].imageUrl = '';
  const faq = partial.sections.find((section) => section.type === 'FAQ');
  if (!faq || faq.type !== 'FAQ') throw Error('Expected faq');
  faq.config.items[0].answer = 'Tarif berlaku Sabtu, Minggu, dan hari libur nasional.';

  const upgraded = upgradeHomeDocument(partial, '/media/lapangan-a.jpg');
  assert.deepEqual(upgraded.sections.map((section) => section.type), ['HERO', 'FEATURES', 'FIELDS', 'STEPS', 'CARDS', 'GALLERY', 'FAQ', 'MAP', 'CTA']);
  const upgradedHero = upgraded.sections.find((section) => section.type === 'HERO');
  assert.equal(upgradedHero?.type === 'HERO' && upgradedHero.config.title, 'More than');
  assert.equal(upgradedHero?.type === 'HERO' && upgradedHero.config.imageUrl, '/media/lapangan-a.jpg');
  const upgradedFields = upgraded.sections.find((section) => section.type === 'FIELDS');
  assert.equal(upgradedFields?.type === 'FIELDS' && upgradedFields.config.items[0].imageUrl, '/media/lapangan-a.jpg');
  const upgradedGallery = upgraded.sections.find((section) => section.type === 'GALLERY');
  assert.equal(upgradedGallery?.type === 'GALLERY' && upgradedGallery.config.items[0].imageUrl, '/media/lapangan-a.jpg');
  assert.equal(upgradedGallery?.type === 'GALLERY' && upgradedGallery.config.items[2].imageUrl, '/background.jpg');
  assert.equal(JSON.stringify(upgraded).toLowerCase().includes('libur'), false);
});
