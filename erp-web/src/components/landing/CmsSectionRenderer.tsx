'use client';

import Link from 'next/link';
import type { CmsDocument } from '@/lib/cms/document';
import { isSafeCmsUrl } from '@/lib/cms/url';

const safe = (url: string | undefined) => url && isSafeCmsUrl(url) ? url : '';
function Image({ url, alt = '', hero = false }: { url?: string; alt?: string; hero?: boolean }) {
  return safe(url) ? <img src={url} alt={alt} loading={hero ? 'eager' : 'lazy'} className="aspect-[4/3] w-full rounded-xl object-cover" /> : null;
}

/** Shared renderer: React text escaping and URL validation also protect unsaved previews. */
export function CmsSectionRenderer({ document }: { document: CmsDocument }) {
  return <div className="min-w-0 break-words bg-[#F8F7F2]">{document.sections.filter(s => s.isVisible).map(section => {
    if (section.type === 'HERO') {
      const c = section.config;
      return <section key={section.id} className="bg-brand-deep px-5 py-16 text-white"><div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-2"><div><p className="text-xs font-bold text-brand-lime">{c.badge}</p><h1 className="mt-4 text-4xl font-extrabold">{c.title} <span className="text-brand-lime">{c.highlight}</span></h1><p className="mt-5">{c.description}</p>{safe(c.ctaHref) && c.ctaLabel && <Link className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-brand-emerald p-3" href={c.ctaHref}>{c.ctaLabel}</Link>}</div><Image url={c.imageUrl} hero /></div></section>;
    }
    if (section.type === 'TEXT') {
      const c = section.config;
      return <section key={section.id} className="px-5 py-14"><div className={`mx-auto max-w-3xl ${c.align === 'CENTER' ? 'text-center' : ''}`}><p className="text-xs font-bold text-brand-emerald">{c.eyebrow}</p><h2 className="mt-2 text-3xl font-bold">{c.title}</h2><p className="mt-4 whitespace-pre-line text-muted">{c.body}</p></div></section>;
    }
    if (section.type === 'CARDS') {
      const c = section.config;
      return <section key={section.id} className="bg-white px-5 py-14"><div className="mx-auto max-w-6xl"><h2 className="text-3xl font-bold">{c.title}</h2><p className="mt-2 text-muted">{c.description}</p><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{c.cards.filter(item => item.isVisible !== false).map(item => <article key={item.id} className="min-w-0 rounded-2xl border p-5"><Image url={item.imageUrl} alt={item.altText} /><span className="material-symbols-outlined text-brand-emerald">{item.icon}</span><h3 className="mt-3 font-bold">{safe(item.href) ? <Link href={item.href}>{item.title}</Link> : item.title}</h3><p className="mt-1 text-sm text-muted">{item.body}</p></article>)}</div></div></section>;
    }
    if (section.type === 'GALLERY') {
      const c = section.config;
      return <section key={section.id} className="px-5 py-14"><div className="mx-auto max-w-6xl"><h2 className="text-3xl font-bold">{c.title}</h2><p className="mt-2 text-muted">{c.description}</p><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{c.items.filter(item => item.isVisible !== false).map(item => <figure key={item.id} className="min-w-0 overflow-hidden rounded-2xl bg-white"><Image url={item.imageUrl} alt={item.altText} /><figcaption className="p-3 text-xs text-muted">{item.caption}</figcaption></figure>)}</div></div></section>;
    }
    if (section.type === 'FAQ') {
      const c = section.config;
      return <section key={section.id} className="bg-white px-5 py-14"><div className="mx-auto max-w-3xl"><h2 className="text-3xl font-bold">{c.title}</h2><div className="mt-6 space-y-3">{c.items.filter(item => item.isVisible !== false).map(item => <details key={item.id} className="rounded-xl border p-4"><summary className="min-h-11 cursor-pointer font-bold">{item.question}</summary><p className="mt-3 whitespace-pre-line text-muted">{item.answer}</p></details>)}</div></div></section>;
    }
    if (section.type === 'CTA') {
      const c = section.config;
      return <section key={section.id} className="bg-brand-forest px-5 py-14 text-white"><div className="mx-auto max-w-3xl text-center"><Image url={c.imageUrl} alt={c.altText} /><h2 className="mt-3 text-3xl font-bold">{c.title}</h2><p className="mt-3">{c.body}</p>{safe(c.buttonHref) && c.buttonLabel && <Link href={c.buttonHref} className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-brand-lime p-3 text-brand-deep">{c.buttonLabel}</Link>}</div></section>;
    }
    if (section.type === 'REVIEWS') {
      const c = section.config;
      return <section key={section.id} className="bg-white px-5 py-14"><div className="mx-auto max-w-3xl text-center"><p className="text-xs font-bold text-brand-emerald">{c.eyebrow}</p><h2 className="mt-2 text-3xl font-bold">{c.title}</h2>{c.description && <p className="mt-3 text-muted">{c.description}</p>}<p className="mt-5 rounded-xl bg-surface-container p-4 text-xs text-muted">Ulasan publik hanya berasal dari ulasan pelanggan berstatus APPROVED di database. Pratinjau ini tidak menampilkan testimoni contoh.</p>{safe(c.ctaHref) && c.ctaLabel && <Link href={c.ctaHref} className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-brand-emerald p-3 text-white">{c.ctaLabel}</Link>}</div></section>;
    }
    return null;
  })}</div>;
}
