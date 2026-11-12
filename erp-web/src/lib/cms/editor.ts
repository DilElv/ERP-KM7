import type { CmsSection } from './document';

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export function duplicateSection(section: CmsSection): CmsSection {
  const copy = structuredClone(section);
  copy.id = crypto.randomUUID();
  if (copy.type === 'CARDS') copy.config.cards.forEach(item => { item.id = crypto.randomUUID(); });
  if (copy.type === 'GALLERY' || copy.type === 'FAQ') copy.config.items.forEach(item => { item.id = crypto.randomUUID(); });
  return copy;
}

export function sectionTemplate(type: CmsSection['type']): CmsSection {
  const base = { id: crypto.randomUUID(), isVisible: true };
  const item = { id: crypto.randomUUID(), isVisible: true };
  if (type === 'HERO') return { ...base, type, config: { badge: '', title: '', highlight: '', description: '', imageUrl: '', ctaLabel: '', ctaHref: '/jadwal-tarif' } };
  if (type === 'TEXT') return { ...base, type, config: { eyebrow: '', title: '', body: '', align: 'LEFT' } };
  if (type === 'CARDS') return { ...base, type, config: { title: '', description: '', cards: [{ ...item, icon: 'sports_soccer', title: '', body: '', href: '', imageUrl: '', altText: '' }] } };
  if (type === 'GALLERY') return { ...base, type, config: { title: '', description: '', items: [{ ...item, imageUrl: '', altText: '', caption: '' }] } };
  if (type === 'FAQ') return { ...base, type, config: { title: '', items: [{ ...item, question: '', answer: '' }] } };
  if (type === 'REVIEWS') return { ...base, type, config: { eyebrow: 'Review Komunitas', title: 'Ulasan Terverifikasi', description: '', ctaLabel: 'Cek jadwal', ctaHref: '/jadwal-tarif', limit: 12 } };
  if (type === 'VIDEO') return { ...base, type, config: { eyebrow: '', title: '', description: '', videoUrl: '', posterUrl: '', caption: '', aspect: '16:9' } };
  if (type === 'MAP') return { ...base, type, config: { title: '', description: '', address: '', mapsUrl: '', embedUrl: '' } };
  return { ...base, type, config: { title: '', body: '', buttonLabel: '', buttonHref: '/jadwal-tarif', imageUrl: '', altText: '' } };
}
