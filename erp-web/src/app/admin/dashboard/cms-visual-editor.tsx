'use client';

import { useEffect, useState } from 'react';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';
import { Button, Card, Field, Input, Textarea } from '@/components/ui';
import { CMS_PAGE_KEYS, cmsDocumentSchema, emptyCmsDocument, type CmsDocument, type CmsPageKey, type CmsSection } from '@/lib/cms/document';
import { duplicateSection, moveItem, sectionTemplate } from '@/lib/cms/editor';
import CmsMediaLibrary from './cms-media-library';

type Item = { id: string; isVisible: boolean; [key: string]: string | boolean };
const labels: Record<string, string> = { title: 'Judul', description: 'Deskripsi', badge: 'Badge', highlight: 'Sorotan', imageUrl: 'Gambar', altText: 'Teks alternatif', ctaLabel: 'Label CTA', ctaHref: 'Tautan CTA', eyebrow: 'Eyebrow', body: 'Isi', icon: 'Ikon', href: 'Tautan', caption: 'Caption', question: 'Pertanyaan', answer: 'Jawaban', buttonLabel: 'Label tombol', buttonHref: 'Tautan tombol', canonical: 'Canonical URL', videoUrl: 'Video', posterUrl: 'Poster video', aspect: 'Rasio video', address: 'Alamat', mapsUrl: 'Tautan Google Maps', embedUrl: 'URL embed Google Maps (opsional)' };

function Fields({ value, onChange }: { value: Record<string, unknown>; onChange: (key: string, value: string | number) => void }) {
  const [picker, setPicker] = useState<{ kind: 'image' | 'video'; key: string } | null>(null);
  return <div className="grid min-w-0 gap-3">{Object.entries(value).filter(([key, val]) => typeof val === 'string' && key !== 'id').map(([key, val]) => <Field key={key} label={labels[key] || key}>
    {key === 'align' ? <select className="min-h-11 w-full rounded-xl border p-2" value={String(val)} onChange={e => onChange(key, e.target.value)}><option value="LEFT">Kiri</option><option value="CENTER">Tengah</option></select> : key === 'aspect' ? <select className="min-h-11 w-full rounded-xl border p-2" value={String(val)} onChange={e => onChange(key, e.target.value)}><option value="16:9">16:9 (landscape)</option><option value="9:16">9:16 (vertikal)</option><option value="1:1">1:1 (persegi)</option></select> : key === 'limit' ? <Input type="number" min={1} max={48} value={String(val)} onChange={e => onChange(key, Number(e.target.value) || 1)} /> : ['body', 'description', 'answer'].includes(key) ? <Textarea value={String(val)} onChange={e => onChange(key, e.target.value)} /> : <Input value={String(val)} onChange={e => onChange(key, e.target.value)} />}
    {(key === 'imageUrl' || key === 'posterUrl') && <Button variant="secondary" onClick={() => setPicker({ kind: 'image', key })}>Pilih / ganti gambar</Button>}
    {key === 'videoUrl' && <Button variant="secondary" onClick={() => setPicker({ kind: 'video', key })}>Pilih / ganti video</Button>}
  </Field>)}{picker && <CmsMediaLibrary kind={picker.kind} onPick={asset => { onChange(picker.key, asset.url); setPicker(null); }} />}</div>;
}

export default function CmsVisualEditor() {
  const [document, setDocument] = useState<CmsDocument>(emptyCmsDocument);
  const [saved, setSaved] = useState<CmsDocument>(emptyCmsDocument);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageKey, setPageKey] = useState<CmsPageKey>('home');
  const [mode, setMode] = useState('desktop');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadedPage, setLoadedPage] = useState<CmsPageKey | null>(null);
  const selected = document.sections.find(s => s.id === selectedId);
  const dirty = JSON.stringify(document) !== JSON.stringify(saved);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadedPage(null);
    void (async () => {
      try {
        const options = { signal: controller.signal };
        let res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`, options);
        if (res.status === 404) {
          const created = await fetch('/api/v1/admin/cms/pages', { ...options, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: pageKey, title: pageKey }) });
          if (!created.ok) throw Error('Gagal membuat halaman CMS.');
          res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`, options);
        }
        const data = await res.json();
        if (!res.ok || !data.success) throw Error(data.message || 'Gagal memuat CMS.');
        const parsed = cmsDocumentSchema.parse(data.page.draft);
        if (!controller.signal.aborted) { setDocument(parsed); setSaved(parsed); setSelectedId(parsed.sections[0]?.id ?? null); setLoadedPage(pageKey); setNotice(''); }
      } catch (error) { if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : 'Gagal memuat CMS.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [pageKey]);

  const update = (next: CmsSection) => setDocument(current => ({ ...current, sections: current.sections.map(s => s.id === next.id ? next : s) }));
  const reorder = (from: number, to: number) => setDocument(current => ({ ...current, sections: moveItem(current.sections, from, to) }));
  const persist = async (publish: boolean) => {
    if (loadedPage !== pageKey) { setNotice('Halaman belum berhasil dimuat. Muat ulang sebelum menyimpan.'); return; }
    const parsed = cmsDocumentSchema.safeParse(document);
    if (!parsed.success) { setNotice(parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('\n')); return; }
    if (publish && !confirm('Publikasikan draft ke website publik?')) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document: parsed.data }) });
      const data = await res.json();
      if (!res.ok || !data.success) throw Error(data.message || 'Draft gagal disimpan.');
      setSaved(parsed.data); setDocument(parsed.data);
      if (publish) {
        const result = await fetch(`/api/v1/admin/cms/pages/${pageKey}/publish`, { method: 'POST' });
        const payload = await result.json();
        if (!result.ok || !payload.success) throw Error(payload.message || 'Publish gagal. Draft telah disimpan.');
      }
      setNotice(publish ? 'Konten berhasil dipublikasikan.' : 'Draft tersimpan.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Permintaan gagal.'); }
    finally { setBusy(false); }
  };

  return <fieldset disabled={busy || loading} className="min-w-0 space-y-4">
    <Card className="flex flex-wrap items-center gap-3 p-4"><h2 className="font-bold">Visual Content Editor</h2><select aria-label="Halaman CMS" value={pageKey} className="min-h-11 rounded-xl border p-2" onChange={e => { if (!dirty || confirm('Buang perubahan yang belum disimpan?')) setPageKey(e.target.value as CmsPageKey); }}>{CMS_PAGE_KEYS.map(key => <option key={key}>{key}</option>)}</select><span className="text-xs">{dirty ? 'Perubahan belum disimpan' : 'Tersimpan'}</span><Button disabled={!dirty} onClick={() => setDocument(saved)}>Reset</Button><Button onClick={() => void persist(false)}>Simpan draft</Button><Button onClick={() => void persist(true)}>Publish</Button></Card>
    <p role="status" aria-live="polite" className="whitespace-pre-wrap break-words text-sm">{loading ? 'Memuat CMS…' : notice}</p>
    <Card className="p-4"><h3 className="mb-3 font-bold">Metadata SEO</h3><Fields value={{ ...document.meta, imageUrl: document.meta.imageUrl || '', canonical: document.meta.canonical || '' }} onChange={(key, value) => setDocument(d => ({ ...d, meta: { ...d.meta, [key]: value } }))} /></Card>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)]">
      <Card className="min-w-0 p-3"><p className="mb-2 text-xs">Seret section, atau gunakan tombol naik/turun.</p>{document.sections.map((section, index) => <button key={section.id} type="button" draggable onDragStart={e => e.dataTransfer.setData('text/x-cms-section', String(index))} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const source = e.dataTransfer.getData('text/x-cms-section'); if (source !== '') reorder(Number(source), index); }} onClick={() => setSelectedId(section.id)} className={`min-h-11 w-full rounded-xl p-2 text-left text-sm focus-visible:ring-2 ${section.id === selectedId ? 'bg-brand-mint' : ''}`}>{index + 1}. {section.type} {section.isVisible ? '' : '(tersembunyi)'}</button>)}<div className="mt-4 grid grid-cols-2 gap-2">{(['HERO', 'TEXT', 'CARDS', 'GALLERY', 'FAQ', 'CTA', 'REVIEWS', 'VIDEO', 'MAP'] as const).map(type => <Button key={type} disabled={document.sections.length >= 40} onClick={() => { const section = sectionTemplate(type); setDocument(d => ({ ...d, sections: [...d.sections, section] })); setSelectedId(section.id); }}>+ {type}</Button>)}</div></Card>
      <Card className="min-w-0 p-4">{selected ? <SectionEditor key={selected.id} section={selected} onChange={update} onMove={direction => { const index = document.sections.indexOf(selected); reorder(index, index + direction); }} onDuplicate={() => { const next = duplicateSection(selected); setDocument(d => ({ ...d, sections: [...d.sections, next] })); setSelectedId(next.id); }} onDelete={() => { if (confirm('Hapus section ini dari draft?')) { setDocument(d => ({ ...d, sections: d.sections.filter(s => s.id !== selected.id) })); setSelectedId(null); } }} /> : <p>Pilih section untuk mengedit.</p>}</Card>
      <Card className="min-w-0 overflow-hidden"><div className="flex flex-wrap gap-2 p-3">{['desktop', 'tablet', 'mobile'].map(value => <Button key={value} variant="secondary" onClick={() => setMode(value)}>{value}</Button>)}</div><div className="bg-slate-100 p-2"><div className={`mx-auto overflow-hidden bg-white ${mode === 'mobile' ? 'max-w-[375px]' : mode === 'tablet' ? 'max-w-[768px]' : 'w-full'}`}><CmsSectionRenderer document={document} /></div></div></Card>
    </div>
  </fieldset>;
}

function SectionEditor({ section, onChange, onMove, onDuplicate, onDelete }: { section: CmsSection; onChange: (section: CmsSection) => void; onMove: (direction: -1 | 1) => void; onDuplicate: () => void; onDelete: () => void }) {
  const config = section.config;
  const set = (key: string, value: unknown) => onChange({ ...section, config: { ...config, [key]: value } } as CmsSection);
  const itemKey = section.type === 'CARDS' ? 'cards' : 'items';
  const items = ('cards' in config ? config.cards : 'items' in config ? config.items : []) as Item[];
  const limit = section.type === 'CARDS' ? 12 : section.type === 'FAQ' ? 20 : 24;
  const fields = { ...config, ...(['CARDS', 'CTA'].includes(section.type) ? { imageUrl: 'imageUrl' in config ? config.imageUrl || '' : '', altText: 'altText' in config ? config.altText || '' : '' } : {}) };
  if (section.type === 'CARDS') { delete (fields as Record<string, unknown>).imageUrl; delete (fields as Record<string, unknown>).altText; }
  return <div className="space-y-4"><h3 className="font-bold">{section.type}</h3><div className="flex flex-wrap gap-2"><Button aria-label="Monter section" onClick={() => onMove(-1)}>↑ Naik</Button><Button onClick={() => onMove(1)}>↓ Turun</Button><Button onClick={onDuplicate}>Duplikasi</Button><Button variant="danger" onClick={onDelete}>Hapus</Button></div><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={section.isVisible} onChange={e => onChange({ ...section, isVisible: e.target.checked })} />Tampilkan section</label><Fields value={fields} onChange={set} />
    {items.map((item, index) => <div key={item.id} className="space-y-3 rounded-xl border p-3" draggable onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData('text/x-cms-item', String(index)); }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const source = e.dataTransfer.getData('text/x-cms-item'); if (source !== '') set(itemKey, moveItem(items, Number(source), index)); }}><p className="font-bold">Item {index + 1}</p><Fields value={section.type === 'CARDS' ? { ...item, imageUrl: item.imageUrl || '', altText: item.altText || '' } : item} onChange={(key, value) => set(itemKey, items.map((entry, i) => i === index ? { ...entry, [key]: value } : entry))} /><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={item.isVisible !== false} onChange={e => set(itemKey, items.map((entry, i) => i === index ? { ...entry, isVisible: e.target.checked } : entry))} />Tampilkan item</label><div className="flex flex-wrap gap-2"><Button disabled={index === 0} onClick={() => set(itemKey, moveItem(items, index, index - 1))}>↑ Naik</Button><Button disabled={index === items.length - 1} onClick={() => set(itemKey, moveItem(items, index, index + 1))}>↓ Turun</Button><Button disabled={items.length >= limit} onClick={() => set(itemKey, [...items, { ...item, id: crypto.randomUUID() }])}>Duplikasi</Button><Button disabled={items.length <= 1} variant="danger" onClick={() => { if (confirm('Hapus item ini?')) set(itemKey, items.filter(entry => entry.id !== item.id)); }}>Hapus</Button></div></div>)}
    {items.length > 0 && <Button disabled={items.length >= limit} onClick={() => { const base = sectionTemplate(section.type).config; const fresh = 'cards' in base ? base.cards[0] : 'items' in base ? base.items[0] : null; if (fresh) set(itemKey, [...items, fresh]); }}>Tambah item</Button>}
  </div>;
}
