'use client';

import Link from 'next/link';
import type { CmsDocument } from '@/lib/cms/document';

/** Renderer bersama untuk halaman publik dan panel preview CMS. */
export function CmsSectionRenderer({ document }: { document: CmsDocument }) {
  return (
    <div className="bg-[#F8F7F2]">
      {document.sections.filter((section) => section.isVisible).map((section) => {
        if (section.type === 'HERO') {
          const c = section.config;
          return <section key={section.id} className="relative isolate overflow-hidden bg-brand-deep px-5 py-20 text-white sm:px-8 lg:py-28"><div className="absolute inset-0 -z-10 bg-cover bg-center opacity-35" style={{ backgroundImage: c.imageUrl ? `url(${c.imageUrl})` : undefined }} /><div className="mx-auto max-w-6xl"><p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-lime">{c.badge}</p><h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-[-0.04em] sm:text-6xl">{c.title} <span className="text-brand-lime">{c.highlight}</span></h1><p className="mt-5 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">{c.description}</p>{c.ctaLabel && c.ctaHref && <Link className="mt-7 inline-flex rounded-xl bg-brand-emerald px-5 py-3 text-sm font-bold text-white" href={c.ctaHref}>{c.ctaLabel}</Link>}</div></section>;
        }
        if (section.type === 'TEXT') {
          const c = section.config;
          return <section key={section.id} className="px-5 py-14 sm:px-8"><div className={`mx-auto max-w-3xl ${c.align === 'CENTER' ? 'text-center' : ''}`}><p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-emerald">{c.eyebrow}</p><h2 className="mt-2 text-3xl font-extrabold tracking-[-0.03em] text-ink">{c.title}</h2><p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted">{c.body}</p></div></section>;
        }
        if (section.type === 'CARDS') {
          const c = section.config;
          return <section key={section.id} className="bg-white px-5 py-14 sm:px-8"><div className="mx-auto max-w-6xl"><h2 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">{c.title}</h2><p className="mt-2 max-w-2xl text-sm text-muted">{c.description}</p><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{c.cards.map((card) => <Link href={card.href || '#'} key={card.id} className="rounded-2xl border border-line p-5 transition hover:border-brand-emerald/40"><span className="material-symbols-outlined text-brand-emerald">{card.icon}</span><h3 className="mt-3 font-extrabold text-ink">{card.title}</h3><p className="mt-1 text-sm leading-relaxed text-muted">{card.body}</p></Link>)}</div></div></section>;
        }
        if (section.type === 'GALLERY') {
          const c = section.config;
          return <section key={section.id} className="px-5 py-14 sm:px-8"><div className="mx-auto max-w-6xl"><h2 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">{c.title}</h2><p className="mt-2 text-sm text-muted">{c.description}</p><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{c.items.map((item) => <figure key={item.id} className="overflow-hidden rounded-2xl bg-white"><img src={item.imageUrl} alt={item.altText} className="aspect-[4/3] w-full object-cover" /><figcaption className="p-3 text-xs text-muted">{item.caption}</figcaption></figure>)}</div></div></section>;
        }
        if (section.type === 'FAQ') {
          const c = section.config;
          return <section key={section.id} className="bg-white px-5 py-14 sm:px-8"><div className="mx-auto max-w-3xl"><h2 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">{c.title}</h2><div className="mt-6 space-y-3">{c.items.map((item) => <details key={item.id} className="rounded-xl border border-line p-4"><summary className="cursor-pointer text-sm font-bold text-ink">{item.question}</summary><p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">{item.answer}</p></details>)}</div></div></section>;
        }
        const c = section.config;
        return <section key={section.id} className="bg-brand-forest px-5 py-14 text-white sm:px-8"><div className="mx-auto max-w-3xl text-center"><h2 className="text-3xl font-extrabold tracking-[-0.03em]">{c.title}</h2><p className="mt-3 text-sm text-white/80">{c.body}</p>{c.buttonLabel && c.buttonHref && <Link href={c.buttonHref} className="mt-6 inline-flex rounded-xl bg-brand-lime px-5 py-3 text-sm font-bold text-brand-deep">{c.buttonLabel}</Link>}</div></section>;
      })}
    </div>
  );
}
