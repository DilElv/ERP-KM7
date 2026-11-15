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
  if ('cards' in copy.config) copy.config.cards.forEach(item => { item.id = crypto.randomUUID(); });
  if ('items' in copy.config) copy.config.items.forEach(item => { item.id = crypto.randomUUID(); });
  return copy;
}

export function sectionTemplate(type: CmsSection['type']): CmsSection {
  const base = { id: crypto.randomUUID(), isVisible: true };
  const item = { id: crypto.randomUUID(), isVisible: true };
  if (type === 'HERO') return { ...base, type, config: { badge: '', title: '', highlight: '', description: '', imageUrl: '', ctaLabel: '', ctaHref: '/jadwal-tarif' } };
  if (type === 'TEXT') return { ...base, type, config: { eyebrow: '', title: '', body: '', align: 'LEFT' } };
  if (type === 'FEATURES') return { ...base, type, config: { title: '', description: '', items: [{ ...item, icon: 'sports_soccer', value: '', text: '' }] } };
  if (type === 'FIELDS') return { ...base, type, config: { eyebrow: 'Pilih Lapangan', title: '', description: '', items: [{ ...item, label: '', name: '', tag: '', text: '', imageUrl: '', altText: '', href: '/jadwal-tarif' }] } };
  if (type === 'STEPS') return { ...base, type, config: { eyebrow: 'Booking Flow', title: '', description: '', ctaLabel: 'Mulai Booking', ctaHref: '/jadwal-tarif', items: [{ ...item, title: '', text: '' }] } };
  if (type === 'CARDS') return { ...base, type, config: { title: '', description: '', cards: [{ ...item, icon: 'sports_soccer', title: '', body: '', href: '', imageUrl: '', altText: '' }] } };
  if (type === 'GALLERY') return { ...base, type, config: { title: '', description: '', items: [{ ...item, imageUrl: '', altText: '', caption: '' }] } };
  if (type === 'FAQ') return { ...base, type, config: { title: '', items: [{ ...item, question: '', answer: '' }] } };
  if (type === 'REVIEWS') return { ...base, type, config: { eyebrow: 'Review Komunitas', title: 'Ulasan Terverifikasi', description: '', ctaLabel: 'Cek jadwal', ctaHref: '/jadwal-tarif', limit: 12 } };
  if (type === 'VIDEO') return { ...base, type, config: { eyebrow: '', title: '', description: '', videoUrl: '', posterUrl: '', caption: '', aspect: '16:9' } };
  if (type === 'MAP') return { ...base, type, config: { title: '', description: '', address: '', mapsUrl: '', embedUrl: '' } };
  return { ...base, type, config: { title: '', body: '', buttonLabel: '', buttonHref: '/jadwal-tarif', imageUrl: '', altText: '' } };
}
