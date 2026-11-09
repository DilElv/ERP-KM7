'use client';

import { useEffect, useMemo, useState } from 'react';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';
import { Button, Card, Field, Input, SectionHeader, Textarea } from '@/components/ui';
import type { CmsDocument, CmsPageKey, CmsSection } from '@/lib/cms/document';
import { CMS_PAGE_KEYS, emptyCmsDocument } from '@/lib/cms/document';

const uid = () => crypto.randomUUID();
const template = (type: CmsSection['type']): CmsSection => {
  const id = uid();
  if (type === 'HERO') return { id, type, isVisible: true, config: { badge: 'KM7 MINISOCCER ARENA', title: 'Main dengan', highlight: 'nyaman.', description: 'Atur konten ini dari CMS tanpa redeploy.', imageUrl: '', ctaLabel: 'Booking sekarang', ctaHref: '/jadwal-tarif' } };
  if (type === 'TEXT') return { id, type, isVisible: true, config: { eyebrow: 'Tentang KM7', title: 'Judul section', body: 'Tulis informasi yang relevan untuk pelanggan.', align: 'LEFT' } };
  if (type === 'CARDS') return { id, type, isVisible: true, config: { title: 'Keunggulan', description: 'Kelola kartu dari editor.', cards: [{ id: uid(), icon: 'sports_soccer', title: 'Kartu baru', body: 'Deskripsi singkat.', href: '' }] } };
  if (type === 'GALLERY') return { id, type, isVisible: true, config: { title: 'Galeri', description: 'Pilih gambar dari media library.', items: [{ id: uid(), imageUrl: '', altText: 'Foto KM7', caption: 'Keterangan foto' }] } };
  if (type === 'FAQ') return { id, type, isVisible: true, config: { title: 'Pertanyaan umum', items: [{ id: uid(), question: 'Pertanyaan baru', answer: 'Jawaban baru' }] } };
  return { id, type: 'CTA', isVisible: true, config: { title: 'Siap bermain?', body: 'Cek jadwal dan booking lapangan Anda.', buttonLabel: 'Lihat jadwal', buttonHref: '/jadwal-tarif' } };
};

export default function CmsVisualEditor() {
  const [document, setDocument] = useState<CmsDocument>(() => emptyCmsDocument());
  const [saved, setSaved] = useState<CmsDocument>(() => emptyCmsDocument());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageKey, setPageKey] = useState<CmsPageKey>('home');
  const [mode, setMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const selected = useMemo(() => document.sections.find((section) => section.id === selectedId) ?? null, [document, selectedId]);
  const dirty = JSON.stringify(document) !== JSON.stringify(saved);

  useEffect(() => {
    void (async () => {
      let res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`);
      if (res.status === 404) {
        const title = ({ home: 'Beranda KM7 Minisoccer', about: 'Tentang KM7', facilities: 'Fasilitas KM7', location: 'Lokasi KM7', reviews: 'Ulasan KM7' } as const)[pageKey];
        await fetch('/api/v1/admin/cms/pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: pageKey, title }) });
        res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`);
      }
      const data = await res.json();
      if (!data.success) return setNotice(data.message || 'Gagal memuat CMS.');
      setDocument(data.page.draft); setSaved(data.page.draft); setSelectedId(data.page.draft.sections?.[0]?.id ?? null);
    })();
  }, [pageKey]);

  const updateSection = (next: CmsSection) => setDocument((current) => ({ ...current, sections: current.sections.map((section) => section.id === next.id ? next : section) }));
  const add = (type: CmsSection['type']) => { const section = template(type); setDocument((current) => ({ ...current, sections: [...current.sections, section] })); setSelectedId(section.id); };
  const move = (id: string, direction: -1 | 1) => setDocument((current) => { const index = current.sections.findIndex((s) => s.id === id); const target = index + direction; if (target < 0 || target >= current.sections.length) return current; const sections = [...current.sections]; [sections[index], sections[target]] = [sections[target], sections[index]]; return { ...current, sections }; });
  const save = async () => { setBusy(true); const res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document }) }); const data = await res.json(); setBusy(false); setNotice(data.message || 'Draft tersimpan.'); if (data.success) setSaved(document); };
  const publish = async () => { if (!confirm('Publikasikan draft ke website publik?')) return; await save(); setBusy(true); const res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/publish`, { method: 'POST' }); const data = await res.json(); setBusy(false); setNotice(data.message || 'Publikasi selesai.'); };

  return <div className="space-y-4">
    <Card className="p-4 sm:p-5"><SectionHeader eyebrow="Full Dynamic CMS" title="Visual Content Editor" description="Draft terisolasi dari website publik. Preview berubah langsung dari state editor." icon="palette" action={<><select value={pageKey} onChange={(e) => setPageKey(e.target.value as CmsPageKey)} className="min-h-9 rounded-xl border border-line bg-white px-2 text-xs font-bold text-ink">{CMS_PAGE_KEYS.map((key) => <option key={key} value={key}>{({ home: 'Beranda', about: 'Tentang', facilities: 'Fasilitas', location: 'Lokasi', reviews: 'Ulasan' } as const)[key]}</option>)}</select><span className={`rounded-full px-3 py-1 text-[11px] font-bold ${dirty ? 'bg-amber-50 text-amber-800' : 'bg-brand-mint text-brand-strong'}`}>{dirty ? 'Perubahan belum disimpan' : 'Semua tersimpan'}</span><Button variant="secondary" size="sm" disabled={!dirty || busy} onClick={() => { setDocument(saved); setNotice('Draft dikembalikan ke versi tersimpan.'); }}>Reset</Button><Button size="sm" disabled={!dirty || busy} onClick={() => void save()}>Simpan draft</Button><Button size="sm" disabled={busy} onClick={() => void publish()}>Publish</Button></>} /></Card>
    {notice && <p className="rounded-xl bg-surface-container px-3 py-2 text-xs text-muted">{notice}</p>}
    <div className="grid gap-4 xl:grid-cols-[230px_minmax(260px,0.8fr)_minmax(340px,1.4fr)]">
      <Card className="p-3"><p className="px-2 pb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Section</p><div className="space-y-1">{document.sections.map((section, index) => <button type="button" key={section.id} onClick={() => setSelectedId(section.id)} className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold ${selectedId === section.id ? 'bg-brand-mint text-brand-strong' : 'text-muted hover:bg-surface-container'}`}><span className="material-symbols-outlined text-[17px]">drag_indicator</span><span className="truncate">{index + 1}. {section.type}</span>{!section.isVisible && <span className="ml-auto material-symbols-outlined text-[15px]">visibility_off</span>}</button>)}</div><div className="mt-4 border-t border-line pt-3"><p className="px-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Tambah section</p><div className="mt-2 grid grid-cols-2 gap-1">{(['HERO','TEXT','CARDS','GALLERY','FAQ','CTA'] as CmsSection['type'][]).map((type) => <button type="button" key={type} onClick={() => add(type)} className="rounded-lg border border-line px-2 py-2 text-[10px] font-bold text-muted hover:bg-brand-mint hover:text-brand-strong">+ {type}</button>)}</div></div></Card>
      <Card className="p-4">{selected ? <SectionEditor section={selected} onChange={updateSection} onDelete={() => { setDocument((c) => ({ ...c, sections: c.sections.filter((s) => s.id !== selected.id) })); setSelectedId(null); }} onMove={move} /> : <p className="text-sm text-muted">Pilih atau tambahkan section untuk mulai mengedit.</p>}</Card>
      <Card className="overflow-hidden"><div className="flex items-center justify-between border-b border-line p-3"><p className="text-xs font-extrabold text-ink">Live preview</p><div className="flex gap-1">{(['desktop','tablet','mobile'] as const).map((item) => <button key={item} type="button" onClick={() => setMode(item)} className={`rounded-lg px-2 py-1 text-[10px] font-bold ${mode === item ? 'bg-brand-mint text-brand-strong' : 'text-muted'}`}>{item}</button>)}</div></div><div className="bg-slate-100 p-3"><div className={`mx-auto overflow-auto rounded-xl bg-white shadow ${mode === 'desktop' ? 'w-full' : mode === 'tablet' ? 'max-w-[768px]' : 'max-w-[390px]'}`}><CmsSectionRenderer document={document} /></div></div></Card>
    </div>
  </div>;
}

function SectionEditor({ section, onChange, onDelete, onMove }: { section: CmsSection; onChange: (section: CmsSection) => void; onDelete: () => void; onMove: (id: string, direction: -1 | 1) => void }) {
  const set = (config: CmsSection['config']) => onChange({ ...section, config } as CmsSection);
  const c: any = section.config;
  return <div className="space-y-4"><div className="flex items-center justify-between"><div><p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-emerald">Editor section</p><h3 className="text-base font-extrabold text-ink">{section.type}</h3></div><div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => onMove(section.id, -1)}>↑</Button><Button variant="ghost" size="sm" onClick={() => onMove(section.id, 1)}>↓</Button><Button variant="danger" size="sm" onClick={onDelete}>Hapus</Button></div></div><label className="flex items-center gap-2 text-xs font-bold text-ink"><input type="checkbox" checked={section.isVisible} onChange={(e) => onChange({ ...section, isVisible: e.target.checked })} /> Tampilkan di website</label>{section.type === 'HERO' && <div className="grid gap-3"><Field label="Badge"><Input value={c.badge} onChange={(e) => set({ ...c, badge: e.target.value })} /></Field><Field label="Judul"><Input value={c.title} onChange={(e) => set({ ...c, title: e.target.value })} /></Field><Field label="Teks sorotan"><Input value={c.highlight} onChange={(e) => set({ ...c, highlight: e.target.value })} /></Field><Field label="Deskripsi"><Textarea value={c.description} onChange={(e) => set({ ...c, description: e.target.value })} /></Field><Field label="URL gambar"><Input value={c.imageUrl} onChange={(e) => set({ ...c, imageUrl: e.target.value })} /></Field><Field label="CTA"><Input value={c.ctaLabel} onChange={(e) => set({ ...c, ctaLabel: e.target.value })} /></Field><Field label="Tautan CTA"><Input value={c.ctaHref} onChange={(e) => set({ ...c, ctaHref: e.target.value })} /></Field></div>}{section.type === 'TEXT' && <div className="space-y-3"><Field label="Eyebrow"><Input value={c.eyebrow} onChange={(e) => set({ ...c, eyebrow: e.target.value })} /></Field><Field label="Judul"><Input value={c.title} onChange={(e) => set({ ...c, title: e.target.value })} /></Field><Field label="Isi"><Textarea value={c.body} onChange={(e) => set({ ...c, body: e.target.value })} /></Field></div>}{section.type === 'CTA' && <div className="space-y-3"><Field label="Judul"><Input value={c.title} onChange={(e) => set({ ...c, title: e.target.value })} /></Field><Field label="Isi"><Textarea value={c.body} onChange={(e) => set({ ...c, body: e.target.value })} /></Field><Field label="Tombol"><Input value={c.buttonLabel} onChange={(e) => set({ ...c, buttonLabel: e.target.value })} /></Field><Field label="Tautan"><Input value={c.buttonHref} onChange={(e) => set({ ...c, buttonHref: e.target.value })} /></Field></div>}{['CARDS','GALLERY','FAQ'].includes(section.type) && <p className="rounded-xl bg-surface-container p-3 text-xs leading-relaxed text-muted">Section {section.type} sudah dapat ditambah, diurutkan, ditampilkan/disembunyikan, disimpan sebagai draft, dan dipreview. Editor detail item akan dilanjutkan bersama media library agar item selalu menggunakan aset yang tervalidasi.</p>}</div>;
}
