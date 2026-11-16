'use client';

import { Fragment, type ReactNode } from 'react';
import type { CmsDocument, CmsSection } from '@/lib/cms/document';
import { isSafeCmsUrl } from '@/lib/cms/url';
import type { LandingMediaItem } from '@/lib/landing-cms';
import { HeroView } from './HeroView';
import { LandingFeatureStrip } from './home/LandingFeatureStrip';
import { FieldShowcase } from './home/FieldShowcase';
import { HowToBook } from './home/HowToBook';
import { LandingFacilities } from './home/LandingFacilities';
import { GalleryStrip } from './home/GalleryStrip';
import { FaqSection } from './home/FaqSection';
import { ReviewsSection } from './home/ReviewsSection';
import { CtaBand } from './home/CtaBand';
import { Location } from './Location';

const safe = (url: string | undefined) => url && isSafeCmsUrl(url) ? url : '';
const isUnsupportedCafeContent = (value: string) => /\b(cafe|café|coffee shop|coffee)\b/i.test(value);

function TextSection({ eyebrow, title, body, align = 'LEFT' }: { eyebrow: string; title: string; body: string; align?: 'LEFT' | 'CENTER' }) {
  if (!eyebrow && !title && !body) return null;
  return (
    <section className="bg-[#F5F7F3] px-5 py-16 sm:py-24">
      <div className={`mx-auto max-w-3xl ${align === 'CENTER' ? 'text-center' : ''}`}>
        {eyebrow && <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#087A59]">{eyebrow}</p>}
        {title && <h2 className="mt-3 text-[34px] font-extrabold leading-[1.02] tracking-[-0.05em] text-[#10231B] sm:text-[48px]">{title}</h2>}
        {body && <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-[#617269]">{body}</p>}
      </div>
    </section>
  );
}

function VideoSection({ eyebrow, title, description, videoUrl, posterUrl, caption, aspect }: { eyebrow: string; title: string; description: string; videoUrl: string; posterUrl?: string; caption: string; aspect: string }) {
  const src = safe(videoUrl);
  const poster = safe(posterUrl);
  const ratio = aspect === '9:16' ? 'aspect-[9/16] max-w-sm mx-auto' : aspect === '1:1' ? 'aspect-square max-w-2xl mx-auto' : 'aspect-video';
  return (
    <section className="bg-[#102014] px-5 py-16 text-white sm:py-24">
      <div className="mx-auto max-w-5xl">
        {eyebrow && <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B4E884]">{eyebrow}</p>}
        {title && <h2 className="mt-3 text-[34px] font-extrabold tracking-[-0.04em] sm:text-[48px]">{title}</h2>}
        {description && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/70">{description}</p>}
        <div className={`mt-7 overflow-hidden rounded-2xl bg-black ${ratio}`}>
          {src ? <video className="h-full w-full" controls playsInline preload="metadata" poster={poster || undefined}><source src={src} /></video> : <div className="flex h-full min-h-56 items-center justify-center p-6 text-sm text-white/70">Video belum diunggah.</div>}
        </div>
        {caption && <p className="mt-3 text-center text-xs text-white/70">{caption}</p>}
      </div>
    </section>
  );
}

/** Renderer CMS bersama untuk landing publik dan live preview admin. */
export function CmsSectionRenderer({ document, preview = false, selectedSectionId, onSelectSection, sectionLabel }: {
  document: CmsDocument;
  preview?: boolean;
  selectedSectionId?: string | null;
  onSelectSection?: (id: string) => void;
  sectionLabel?: (section: CmsSection) => string;
}) {
  const visibleSections = document.sections.filter((section) => section.isVisible);
  const needsNavOffset = !preview && visibleSections[0]?.type !== 'HERO';

  // Di pratinjau admin, setiap section dibungkus area klik agar pengguna bisa
  // memilih bagian tanpa harus kembali ke daftar struktur di samping.
  const selectable = (section: CmsSection, node: ReactNode) => {
    if (!onSelectSection) return <Fragment key={section.id}>{node}</Fragment>;
    return (
      <div
        key={section.id}
        data-cms-section-id={section.id}
        data-cms-selected={section.id === selectedSectionId ? 'true' : 'false'}
        data-cms-label={sectionLabel?.(section) ?? section.type}
        role="button"
        tabIndex={0}
        aria-label={`Edit ${sectionLabel?.(section) ?? section.type}`}
        onClickCapture={event => { event.preventDefault(); event.stopPropagation(); onSelectSection(section.id); }}
        onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelectSection(section.id); } }}
      >
        {node}
      </div>
    );
  };

  return (
    <div className={`min-w-0 break-words bg-[#F8F7F2] ${needsNavOffset ? 'pt-20' : ''}`}>
      {visibleSections.map((section) => {
        if (section.type === 'HERO') {
          const c = section.config;
          return selectable(section, <HeroView preview={preview} content={{ badge: c.badge, title: c.title, highlight: c.highlight, description: c.description, imageUrl: c.imageUrl, ctaLabel: c.ctaLabel, ctaHref: c.ctaHref }} />);
        }

        if (section.type === 'FEATURES') {
          const c = section.config;
          const items = c.items.filter((entry) => entry.isVisible !== false && !isUnsupportedCafeContent(`${entry.value} ${entry.text}`));
          return selectable(section, <LandingFeatureStrip items={items} title={c.title} description={c.description} />);
        }

        if (section.type === 'FIELDS') {
          const c = section.config;
          const items = c.items
            .filter((entry) => entry.isVisible !== false && !isUnsupportedCafeContent(`${entry.label} ${entry.name} ${entry.text}`))
            .map((entry) => ({ label: entry.label, name: entry.name, tag: entry.tag, text: entry.text, image: entry.imageUrl, href: entry.href, altText: entry.altText }));
          return selectable(section, <FieldShowcase items={items} eyebrow={c.eyebrow} title={c.title} description={c.description} />);
        }

        if (section.type === 'STEPS') {
          const c = section.config;
          const items = c.items.filter((entry) => entry.isVisible !== false);
          return selectable(section, <HowToBook items={items} eyebrow={c.eyebrow} title={c.title} description={c.description} ctaLabel={c.ctaLabel} ctaHref={c.ctaHref} />);
        }

        if (section.type === 'CARDS') {
          const c = section.config;
          const items = c.cards
            .filter((entry) => entry.isVisible !== false && !isUnsupportedCafeContent(`${entry.title} ${entry.body} ${entry.altText || ''}`))
            .map((entry) => ({ title: entry.title, text: entry.body, image: entry.imageUrl, icon: entry.icon, href: entry.href, altText: entry.altText }));
          return selectable(section, <LandingFacilities items={items} title={c.title} description={c.description} preview={preview} />);
        }

        if (section.type === 'GALLERY') {
          const c = section.config;
          const items: LandingMediaItem[] = c.items
            .filter((entry) => entry.isVisible !== false && !isUnsupportedCafeContent(`${entry.altText} ${entry.caption}`))
            .map((entry, index) => ({ id: entry.id, section: 'GALLERY', title: entry.caption || entry.altText || 'Foto KM7', subtitle: entry.altText || '', imageUrl: entry.imageUrl, altText: entry.altText, sortOrder: index, isActive: true }));
          return selectable(section, <GalleryStrip items={items} eyebrow="Galeri" title={c.title} description={c.description} preview={preview} />);
        }

        if (section.type === 'FAQ') {
          const c = section.config;
          return selectable(section, <FaqSection title={c.title} items={c.items.filter((entry) => entry.isVisible !== false)} preview={preview} />);
        }

        if (section.type === 'CTA') {
          const c = section.config;
          return selectable(section, <CtaBand title={c.title} description={c.body} ctaLabel={c.buttonLabel} ctaHref={c.buttonHref} imageUrl={c.imageUrl} altText={c.altText} />);
        }

        if (section.type === 'MAP') {
          const c = section.config;
          return selectable(section, <Location title={c.title} description={c.description} address={c.address} mapsUrl={safe(c.mapsUrl)} embedUrl={c.embedUrl} />);
        }

        if (section.type === 'TEXT') {
          const c = section.config;
          return selectable(section, <TextSection eyebrow={c.eyebrow} title={c.title} body={c.body} align={c.align} />);
        }

        if (section.type === 'VIDEO') {
          const c = section.config;
          return selectable(section, <VideoSection eyebrow={c.eyebrow} title={c.title} description={c.description} videoUrl={c.videoUrl} posterUrl={c.posterUrl} caption={c.caption} aspect={c.aspect} />);
        }

        if (section.type === 'REVIEWS') {
          const c = section.config;
          return selectable(section, <ReviewsSection eyebrow={c.eyebrow} title={c.title} description={c.description} ctaLabel={c.ctaLabel} ctaHref={safe(c.ctaHref)} limit={c.limit} />);
        }

        return null;
      })}
    </div>
  );
}
