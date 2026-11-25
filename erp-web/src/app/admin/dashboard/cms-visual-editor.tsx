'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CmsSectionRenderer } from '@/components/landing/CmsSectionRenderer';
import { Badge, Button, Card, Field, Input, Textarea } from '@/components/ui';
import { CMS_PAGE_KEYS, cmsDocumentSchema, emptyCmsDocument, type CmsDocument, type CmsPageKey, type CmsSection } from '@/lib/cms/document';
import { defaultHomeDocument } from '@/lib/cms/default-home';
import { duplicateSection, moveItem, sectionTemplate } from '@/lib/cms/editor';
import type { CmsMediaAsset } from './cms-media-library';
import CmsAssetInput from './cms-asset-input';
import { CMS_PAGES } from '@/lib/cms/pages';
import { useCmsPages } from './use-cms-pages';

type Item = { id: string; isVisible: boolean; [key: string]: string | boolean };
type SaveState = 'idle' | 'pending' | 'saving' | 'live' | 'error';

const AUTOSAVE_DELAY_MS = 1000;

const labels: Record<string, string> = { title: 'Judul', description: 'Deskripsi', badge: 'Badge', highlight: 'Sorotan', imageUrl: 'Gambar', altText: 'Teks alternatif', ctaLabel: 'Label CTA', ctaHref: 'Tautan CTA', eyebrow: 'Eyebrow', body: 'Isi', icon: 'Ikon', href: 'Tautan', caption: 'Caption', question: 'Pertanyaan', answer: 'Jawaban', buttonLabel: 'Label tombol', buttonHref: 'Tautan tombol', canonical: 'Canonical URL', videoUrl: 'Video', posterUrl: 'Poster video', aspect: 'Rasio video', address: 'Alamat', mapsUrl: 'Tautan Google Maps', embedUrl: 'URL embed Google Maps (opsional)', value: 'Nilai utama', text: 'Teks pendukung', label: 'Label', name: 'Nama lapangan', tag: 'Keterangan ukuran' };

const sectionLabels: Record<string, string> = {
  HERO: 'Banner Utama',
  TEXT: 'Teks',
  FEATURES: 'Keunggulan',
  FIELDS: 'Lapangan',
  STEPS: 'Cara Booking',
  CARDS: 'Fasilitas',
  GALLERY: 'Galeri',
  FAQ: 'Pertanyaan Umum',
  CTA: 'Ajakan Booking',
  REVIEWS: 'Ulasan',
  VIDEO: 'Video',
  MAP: 'Lokasi & Kontak',
};

const sectionTitle = (section: CmsSection) => section.config.title || sectionLabels[section.type] || section.type;

const statusInfo: Record<SaveState, { label: string; tone: 'neutral' | 'info' | 'success' | 'danger' }> = {
  idle: { label: 'Tersimpan', tone: 'neutral' },
  pending: { label: 'Menunggu autosave', tone: 'info' },
  saving: { label: 'Menyimpan…', tone: 'info' },
  live: { label: 'Live di website', tone: 'success' },
  error: { label: 'Gagal menyimpan', tone: 'danger' },
};

const formatTime = (date: Date | null) =>
  date
    ? date.toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

function Fields({
  value,
  onChange,
  onPickAsset,
  onUploadingChange,
}: {
  value: Record<string, unknown>;
  onChange: (key: string, value: string | number) => void;
  onPickAsset?: (key: string, asset: CmsMediaAsset) => void;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  return <div className="grid min-w-0 gap-3">{Object.entries(value).filter(([key, val]) => (typeof val === 'string' || key === 'limit') && key !== 'id').map(([key, val]) => <Field key={key} label={labels[key] || key}>
    {['imageUrl', 'posterUrl', 'videoUrl'].includes(key) ? <CmsAssetInput value={String(val)} label={labels[key]} kind={key === 'videoUrl' ? 'video' : 'image'} onUploadingChange={onUploadingChange} onChange={url => onChange(key, url)} onPick={asset => { if (onPickAsset) onPickAsset(key, asset); else onChange(key, asset.url); }} /> : key === 'align' ? <select className="min-h-11 w-full rounded-xl border p-2" value={String(val)} onChange={e => onChange(key, e.target.value)}><option value="LEFT">Kiri</option><option value="CENTER">Tengah</option></select> : key === 'aspect' ? <select className="min-h-11 w-full rounded-xl border p-2" value={String(val)} onChange={e => onChange(key, e.target.value)}><option value="16:9">16:9 (landscape)</option><option value="9:16">9:16 (vertikal)</option><option value="1:1">1:1 (persegi)</option></select> : key === 'limit' ? <Input type="number" min={1} max={48} value={String(val)} onChange={e => onChange(key, Number(e.target.value) || 1)} /> : ['body', 'description', 'answer', 'text'].includes(key) ? <Textarea value={String(val)} onChange={e => onChange(key, e.target.value)} /> : <Input value={String(val)} onChange={e => onChange(key, e.target.value)} />}
  </Field>)}</div>;
}

const previewSizes = {
  desktop: { width: 1280, label: 'Desktop' },
  tablet: { width: 768, label: 'Tablet' },
  mobile: { width: 375, label: 'Mobile' },
} as const;

type PreviewMode = keyof typeof previewSizes;

function LivePreviewFrame({ cmsDocument, mode, expanded = false, selectedSectionId, onSelectSection, sectionLabel }: {
  cmsDocument: CmsDocument;
  mode: PreviewMode;
  expanded?: boolean;
  selectedSectionId?: string | null;
  onSelectSection?: (id: string) => void;
  sectionLabel?: (section: CmsSection) => string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [scale, setScale] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);
  const [frameHeight, setFrameHeight] = useState(900);
  const viewportWidth = previewSizes[mode].width;
  const selectSectionRef = useRef(onSelectSection);

  useEffect(() => {
    selectSectionRef.current = onSelectSection;
  }, [onSelectSection]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const update = () => {
      const width = container.clientWidth;
      const nextScale = Math.min(1, Math.max(0.1, width / viewportWidth));
      setContainerWidth(width);
      setScale(nextScale);
      setFrameHeight(Math.max(900, container.clientHeight / nextScale));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, [viewportWidth, expanded]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const doc = frame.contentDocument;
    if (!doc) return;

    doc.open();
    doc.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>');
    doc.close();

    const parentDocument = window.document;
    for (const node of Array.from(parentDocument.querySelectorAll('link[rel="stylesheet"], style'))) {
      const clone = node.cloneNode(true) as HTMLElement;
      if (clone instanceof HTMLLinkElement) clone.href = (node as HTMLLinkElement).href;
      doc.head.appendChild(clone);
    }

    // Penanda section hanya ada di pratinjau admin. Garis putus-putus muncul
    // saat hover dan garis penuh menandai section yang sedang diedit.
    const markerStyle = doc.createElement('style');
    markerStyle.textContent = `
      [data-cms-section-id] { position: relative; cursor: pointer; }
      [data-cms-section-id]:hover { outline: 2px dashed rgba(16, 167, 118, .75); outline-offset: -2px; }
      [data-cms-section-id][data-cms-selected="true"] { outline: 3px solid #10A776; outline-offset: -3px; }
      [data-cms-section-id]::after {
        content: attr(data-cms-label);
        position: absolute; top: 8px; left: 8px; z-index: 9999;
        max-width: calc(100% - 16px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        padding: 4px 9px; border-radius: 9999px; background: #10231B; color: #fff;
        font: 700 11px/1.4 'Plus Jakarta Sans', system-ui, sans-serif;
        pointer-events: none; opacity: 0; transition: opacity .15s ease;
      }
      [data-cms-section-id]:hover::after,
      [data-cms-section-id][data-cms-selected="true"]::after { opacity: 1; }
      [data-cms-section-id][data-cms-selected="true"]::after { background: #087A59; color: #B4E884; }
    `;
    doc.head.appendChild(markerStyle);

    const bodyStyle = getComputedStyle(parentDocument.body);
    doc.documentElement.style.background = '#F8F7F2';
    doc.body.style.margin = '0';
    doc.body.style.background = '#F8F7F2';
    doc.body.style.fontFamily = bodyStyle.fontFamily;
    doc.body.style.color = bodyStyle.color;
    doc.body.style.overflowX = 'hidden';

    // Pratinjau hanya untuk melihat tampilan; jangan biarkan link Next.js
    // mengubah halaman admin saat pengguna mencoba mengklik elemen di preview.
    // Listener native dipakai agar klik section tetap bekerja meskipun pratinjau
    // dirender lewat portal React ke dalam iframe.
    doc.addEventListener('click', event => {
      const target = event.target as HTMLElement | null;
      const sectionElement = target?.closest<HTMLElement>('[data-cms-section-id]');
      if (sectionElement) {
        event.preventDefault();
        event.stopPropagation();
        const id = sectionElement.dataset.cmsSectionId;
        if (id) selectSectionRef.current?.(id);
        return;
      }
      if (target?.closest('a')) event.preventDefault();
    }, true);

    setBody(doc.body);
    return () => setBody(null);
  }, []);

  const scaledWidth = viewportWidth * scale;
  const left = Math.max(0, (containerWidth - scaledWidth) / 2);

  return (
    <div ref={containerRef} className={`relative w-full overflow-hidden bg-[#F8F7F2] ${expanded ? 'h-[calc(100vh-150px)] min-h-[520px]' : 'h-[76vh] min-h-[600px] sm:h-[78vh]'}`}>
      <iframe
        ref={frameRef}
        title={`Pratinjau ${previewSizes[mode].label}`}
        className="absolute top-0 border-0 bg-[#F8F7F2]"
        style={{
          left,
          width: viewportWidth,
          height: frameHeight,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      />
      {body && createPortal(
        <CmsSectionRenderer
          document={cmsDocument}
          preview
          selectedSectionId={selectedSectionId}
          onSelectSection={onSelectSection}
          sectionLabel={sectionLabel}
        />,
        body
      )}
    </div>
  );
}

export default function CmsVisualEditor() {
  const pages = useCmsPages();
  const [document, setDocument] = useState<CmsDocument>(emptyCmsDocument);
  const [saved, setSaved] = useState<CmsDocument>(emptyCmsDocument);
  const [savedJson, setSavedJson] = useState(JSON.stringify(emptyCmsDocument));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingSection, setEditingSection] = useState<CmsSection | null>(null);
  const [pageKey, setPageKey] = useState<CmsPageKey>('home');
  const [mode, setMode] = useState<PreviewMode>('desktop');
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadedPage, setLoadedPage] = useState<CmsPageKey | null>(null);
  const [autoLive, setAutoLive] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [lastLiveAt, setLastLiveAt] = useState<Date | null>(null);

  const documentRef = useRef(document);
  const pageKeyRef = useRef(pageKey);
  const loadedPageRef = useRef<CmsPageKey | null>(null);
  const savedJsonRef = useRef(JSON.stringify(emptyCmsDocument));
  const publishedJsonRef = useRef('');
  const lastFailedJsonRef = useRef<string | null>(null);
  const savingRef = useRef(false);

  const selected = document.sections.find(s => s.id === selectedId);
  const dirty = JSON.stringify(document) !== savedJson;
  const status = statusInfo[saveState];

  useEffect(() => {
    documentRef.current = document;
  }, [document]);

  useEffect(() => {
    pageKeyRef.current = pageKey;
  }, [pageKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadedPageRef.current = null;
    setLoadedPage(null);
    setSaveState('idle');
    void (async () => {
      try {
        const options = { signal: controller.signal };
        let res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`, options);
        if (res.status === 404) {
          const created = await fetch('/api/v1/admin/cms/pages', { ...options, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: pageKey, title: CMS_PAGES[pageKey].label }) });
          if (!created.ok) throw Error('Gagal membuat halaman CMS.');
          res = await fetch(`/api/v1/admin/cms/pages/${pageKey}/draft`, options);
        }
        const data = await res.json();
        if (!res.ok || !data.success) throw Error(data.message || 'Gagal memuat CMS.');
        const parsed = cmsDocumentSchema.parse(data.page.draft);
        const json = JSON.stringify(parsed);
        if (!controller.signal.aborted) {
          documentRef.current = parsed;
          savedJsonRef.current = json;
          publishedJsonRef.current = data.page.published ? JSON.stringify(data.page.published) : '';
          loadedPageRef.current = pageKey;
          lastFailedJsonRef.current = null;
          setDocument(parsed);
          setSaved(parsed);
          setSavedJson(json);
          setSelectedId(parsed.sections[0]?.id ?? null);
          setLoadedPage(pageKey);
          setLastLiveAt(data.page.publishedAt ? new Date(data.page.publishedAt) : null);
          setNotice('');
        }
      } catch (error) { if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : 'Gagal memuat CMS.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [pageKey]);

  const persist = useCallback(async (publish: boolean, options?: { confirmPublish?: boolean; silent?: boolean }) => {
    const key = pageKeyRef.current;
    if (loadedPageRef.current !== key) {
      setNotice('Halaman belum berhasil dimuat. Muat ulang sebelum menyimpan.');
      return false;
    }
    if (options?.confirmPublish && publish && !window.confirm('Publikasikan konten ini ke website publik sekarang?')) return false;
    if (savingRef.current) return false;

    const source = documentRef.current;
    const sourceJson = JSON.stringify(source);
    const parsed = cmsDocumentSchema.safeParse(source);
    if (!parsed.success) {
      lastFailedJsonRef.current = sourceJson;
      setSaveState('error');
      setNotice(parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('\n'));
      return false;
    }

    const canonicalJson = JSON.stringify(parsed.data);
    const needsDraftSave = canonicalJson !== savedJsonRef.current;
    const needsPublish = publish && canonicalJson !== publishedJsonRef.current;
    if (!needsDraftSave && !needsPublish) {
      setSaveState(publish ? 'live' : 'idle');
      return true;
    }

    savingRef.current = true;
    if (!options?.silent) setBusy(true);
    setSaveState('saving');
    setNotice(publish ? 'Menyimpan dan mempublikasikan…' : 'Menyimpan draft…');
    try {
      if (needsDraftSave) {
        const res = await fetch(`/api/v1/admin/cms/pages/${key}/draft`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document: parsed.data }) });
        const data = await res.json();
        if (!res.ok || !data.success) throw Error(data.message || 'Draft gagal disimpan.');
      }
      if (needsPublish) {
        const result = await fetch(`/api/v1/admin/cms/pages/${key}/publish`, { method: 'POST' });
        const payload = await result.json();
        if (!result.ok || !payload.success) throw Error(payload.message || 'Publish gagal. Draft telah tersimpan.');
      }
      if (pageKeyRef.current !== key) return true;

      savedJsonRef.current = canonicalJson;
      setSavedJson(canonicalJson);
      setSaved(parsed.data);
      if (publish) publishedJsonRef.current = canonicalJson;
      if (JSON.stringify(documentRef.current) === sourceJson) {
        documentRef.current = parsed.data;
        setDocument(parsed.data);
      }
      lastFailedJsonRef.current = null;
      setSaveState(publish ? 'live' : 'idle');
      if (publish) setLastLiveAt(new Date());
      setNotice(publish ? `Tersimpan dan live di website (${formatTime(new Date())}).` : 'Draft tersimpan.');
      return true;
    } catch (error) {
      lastFailedJsonRef.current = sourceJson;
      setSaveState('error');
      setNotice(error instanceof Error ? error.message : 'Permintaan gagal.');
      return false;
    } finally {
      savingRef.current = false;
      if (!options?.silent) setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (loading || loadedPage !== pageKey || !dirty || saveState === 'saving') return;
    const currentJson = JSON.stringify(document);
    if (currentJson === lastFailedJsonRef.current) return;
    setSaveState('pending');
    const timer = window.setTimeout(() => {
      void persist(autoLive, { silent: true });
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoLive, dirty, document, loading, loadedPage, pageKey, persist, saveState, savedJson]);

  const reorder = (from: number, to: number) => setDocument(current => ({ ...current, sections: moveItem(current.sections, from, to) }));
  const selectSection = (id: string) => {
    const section = documentRef.current.sections.find(entry => entry.id === id) ?? document.sections.find(entry => entry.id === id);
    if (!section) return;
    setSelectedId(id);
    setEditingSection(structuredClone(section));
  };
  const saveSection = async (section: CmsSection) => {
    if (savingRef.current) { setNotice('Penyimpanan sebelumnya masih berjalan. Coba Simpan lagi setelah selesai.'); return false; }
    const previous = documentRef.current;
    const next = { ...documentRef.current, sections: documentRef.current.sections.map(entry => entry.id === section.id ? section : entry) };
    const parsed = cmsDocumentSchema.safeParse(next);
    if (!parsed.success) {
      setNotice(parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('\n'));
      return false;
    }
    documentRef.current = parsed.data;
    lastFailedJsonRef.current = null;
    const success = await persist(autoLive);
    if (!success) documentRef.current = previous;
    return success;
  };
  const reset = () => {
    documentRef.current = saved;
    lastFailedJsonRef.current = null;
    setDocument(saved);
    setSaveState('idle');
    setNotice('Perubahan yang belum disimpan dibatalkan.');
  };

  return <>
    <fieldset aria-busy={loading} className="min-w-0 space-y-4">
    <Card className="overflow-hidden">
      <div className="border-b border-line bg-gradient-to-r from-brand-mint/70 via-white to-white p-4">
        <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-forest text-white">
              <span className="material-symbols-outlined">palette</span>
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-ink">Editor Halaman — {pages[pageKey].label}</h2>
              <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">
                Klik section di daftar atau pratinjau untuk membuka form judul, teks, gambar, dan isinya. Klik Simpan untuk menerapkan perubahan. Dengan Auto live aktif, hasilnya langsung dipublikasikan.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-xs font-bold text-ink">
              Halaman
              <select aria-label="Halaman CMS" value={pageKey} className="bg-transparent text-xs font-bold outline-none" onChange={e => { const next = e.target.value as CmsPageKey; if (next === pageKey) return; if (dirty && !confirm('Buang perubahan yang belum tersimpan?')) return; setPageKey(next); }}>
                {CMS_PAGE_KEYS.map(key => <option key={key} value={key}>{pages[key].label} ({pages[key].path})</option>)}
              </select>
            </label>
            <Badge tone={status.tone}>{status.label}</Badge>
            <label className="flex min-h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-xs font-bold text-ink">
              <input type="checkbox" checked={autoLive} onChange={e => setAutoLive(e.target.checked)} />
              Auto live
            </label>
            {pageKey === 'home' && <Button variant="secondary" size="sm" disabled={busy || saveState === 'saving'} onClick={() => { if (!confirm('Isi halaman dengan template landing lengkap? Konten yang ada di editor akan diganti.')) return; const next = defaultHomeDocument(); setDocument(next); setSelectedId(next.sections[0]?.id ?? null); }}>Template landing</Button>}
            <Button variant="secondary" size="sm" disabled={!dirty || busy || saveState === 'saving'} onClick={reset}>Reset</Button>
            <Button variant="secondary" size="sm" disabled={!dirty || busy || saveState === 'saving'} onClick={() => void persist(false)}>Draft</Button>
            <Button size="sm" disabled={busy || saveState === 'saving'} onClick={() => void persist(true, { confirmPublish: true })}>Publish</Button>
            <a href={CMS_PAGES[pageKey].path} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-xl border border-line bg-white px-3 text-xs font-bold text-brand-strong hover:bg-brand-mint/60">
              Buka {pages[pageKey].label}
            </a>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[11px] text-muted">
        <p role="status" aria-live="polite" className="min-w-0 whitespace-pre-wrap break-words">{loading ? 'Memuat CMS…' : notice || (dirty ? 'Perubahan menunggu autosave…' : 'Semua perubahan sudah tersimpan.')}</p>
        <span className="shrink-0">Terakhir live: {formatTime(lastLiveAt)} WIB</span>
      </div>
    </Card>

    <p className="rounded-xl border border-line bg-white px-4 py-3 text-xs text-muted">Sedang mengedit <strong className="text-ink">{pages[pageKey].label}</strong> ({pages[pageKey].path}). {pageKey === 'home' ? 'Menu Lapangan, Fasilitas, Galeri, dan Kontak yang mengarah ke bagian Beranda diedit melalui daftar bagian di bawah.' : 'Halaman ini memiliki konten sendiri, terpisah dari bagian yang tampil di Beranda.'}</p>

    <Card className="p-4">
      <details>
        <summary className="cursor-pointer text-sm font-bold text-ink">Metadata SEO <span className="ml-1 text-[11px] font-normal text-muted">(opsional)</span></summary>
        <div className="mt-4"><Fields key={pageKey} value={{ ...document.meta, imageUrl: document.meta.imageUrl || '', canonical: document.meta.canonical || '' }} onChange={(key, value) => setDocument(d => ({ ...d, meta: { ...d.meta, [key]: value } }))} /></div>
      </details>
    </Card>

    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(420px,0.9fr)_minmax(560px,1.1fr)] xl:items-start">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-1 2xl:grid-cols-[200px_minmax(0,1fr)]">
      <Card className="min-w-0 p-3 md:sticky md:top-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-ink">Struktur Halaman</h3>
          <Badge tone="neutral">{document.sections.length} section</Badge>
        </div>
        <p className="mb-2 text-[11px] leading-relaxed text-muted">Seret untuk mengurutkan. Klik section untuk mengedit.</p>
        <div className="max-h-[42vh] space-y-1 overflow-y-auto pr-1 md:max-h-[56vh]">
          {document.sections.map((section, index) => (
            <div
              key={section.id}
              onClick={() => selectSection(section.id)}
              onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
              onDrop={e => { e.preventDefault(); const source = e.dataTransfer.getData('text/x-cms-section'); if (source !== '') reorder(Number(source), index); }}
              className={`flex min-h-11 w-full cursor-pointer items-stretch rounded-xl border text-xs transition ${section.id === selectedId ? 'border-brand-emerald/40 bg-brand-mint text-brand-strong' : 'border-transparent bg-surface-container/40 text-ink hover:border-line hover:bg-white'}`}
            >
              <button
                type="button"
                draggable
                onClick={e => e.stopPropagation()}
                onDragStart={e => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-cms-section', String(index)); }}
                aria-label={`Seret section ${index + 1}: ${sectionTitle(section)}`}
                title="Seret untuk mengurutkan"
                className="flex w-9 shrink-0 cursor-grab items-center justify-center rounded-l-xl text-muted hover:bg-black/5 active:cursor-grabbing"
              >
                <span className="material-symbols-outlined text-[16px]">drag_indicator</span>
              </button>
              <button
                type="button"
                onClick={e => { e.stopPropagation(); selectSection(section.id); }}
                aria-pressed={section.id === selectedId}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-r-xl py-2 pr-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-emerald/40"
              >
                <span className="min-w-0 flex-1"><span className="block truncate font-bold">{index + 1}. {sectionTitle(section)}</span><span className="block text-[10px] text-muted">{sectionLabels[section.type] || section.type}</span></span>
                {!section.isVisible && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">OFF</span>}
              </button>
            </div>
          ))}
          {document.sections.length === 0 && <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">Belum ada section.</p>}
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted">Tambah section</p>
          <div className="grid grid-cols-2 gap-2">
            {(['HERO', 'FEATURES', 'FIELDS', 'STEPS', 'CARDS', 'GALLERY', 'FAQ', 'CTA', 'REVIEWS', 'VIDEO', 'MAP', 'TEXT'] as const).map(type => (
              <Button key={type} size="sm" variant="secondary" disabled={document.sections.length >= 40} onClick={() => { const section = sectionTemplate(type); setDocument(d => ({ ...d, sections: [...d.sections, section] })); setSelectedId(section.id); setEditingSection(section); }}>+ {sectionLabels[type] || type}</Button>
            ))}
          </div>
        </div>
      </Card>

      <Card id="cms-section-editor" className="min-w-0 scroll-mt-4 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-ink">{selected ? sectionTitle(selected) : 'Editor Bagian Halaman'}</h3>
          {selected && <Badge tone="info">{sectionLabels[selected.type] || selected.type}</Badge>}
        </div>
        {selected ? <div className="space-y-3">
          <p className="text-xs text-muted">Klik section atau tombol di bawah untuk membuka form edit.</p>
          <Button onClick={() => selectSection(selected.id)}>Edit {sectionLabels[selected.type]}</Button>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={document.sections.indexOf(selected) === 0} onClick={() => { const index = document.sections.indexOf(selected); reorder(index, index - 1); }}>↑ Naik</Button>
            <Button size="sm" variant="secondary" disabled={document.sections.indexOf(selected) === document.sections.length - 1} onClick={() => { const index = document.sections.indexOf(selected); reorder(index, index + 1); }}>↓ Turun</Button>
            <Button size="sm" variant="secondary" disabled={document.sections.length >= 40} onClick={() => { const next = duplicateSection(selected); setDocument(d => ({ ...d, sections: [...d.sections, next] })); setSelectedId(next.id); setEditingSection(next); }}>Duplikasi</Button>
            <Button size="sm" variant="danger" onClick={() => { if (confirm('Hapus section ini dari draft?')) { setDocument(d => ({ ...d, sections: d.sections.filter(s => s.id !== selected.id) })); setSelectedId(null); } }}>Hapus</Button>
          </div>
        </div> : <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">Klik section untuk membuka form edit.</div>}
      </Card>
      </div>

      <Card className={`min-w-0 overflow-hidden bg-white xl:sticky xl:top-3 ${previewExpanded ? 'fixed inset-3 z-[120] flex flex-col shadow-2xl ring-1 ring-black/10' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-white p-3">
          <div>
            <p className="text-sm font-extrabold text-ink">Pratinjau — {pages[pageKey].label}</p>
            <p className="text-[10px] text-muted">Klik bagian di pratinjau untuk mengedit. Simulasi lebar layar asli: {previewSizes[mode].label} {previewSizes[mode].width}px.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(previewSizes) as PreviewMode[]).map(value => (
              <Button key={value} size="sm" variant={mode === value ? 'primary' : 'secondary'} onClick={() => setMode(value)}>
                {previewSizes[value].label}
              </Button>
            ))}
            <Button size="sm" variant="secondary" onClick={() => setPreviewExpanded(value => !value)}>
              {previewExpanded ? 'Tutup pratinjau' : 'Perbesar'}
            </Button>
          </div>
        </div>
        <div className={`bg-slate-100 p-2 sm:p-4 ${previewExpanded ? 'flex-1 overflow-auto' : ''}`}>
          <div className="mx-auto overflow-hidden rounded-xl border border-line bg-white shadow-sm">
            <LivePreviewFrame cmsDocument={document} mode={mode} expanded={previewExpanded} selectedSectionId={selectedId} onSelectSection={selectSection} sectionLabel={sectionTitle} />
          </div>
        </div>
      </Card>
    </div>
    </fieldset>
    {editingSection && <SectionEditDialog key={editingSection.id} section={editingSection} onSave={saveSection} onClose={() => setEditingSection(null)} notice={notice} publishing={autoLive} />}
  </>;
}

function SectionEditDialog({ section, onSave, onClose, notice, publishing }: { section: CmsSection; onSave: (section: CmsSection) => Promise<boolean>; onClose: () => void; notice: string; publishing: boolean }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(section);
  const [saving, setSaving] = useState(false);
  const [uploads, setUploads] = useState(0);
  const onUploadingChange = useCallback((uploading: boolean) => setUploads(count => Math.max(0, count + (uploading ? 1 : -1))), []);
  const blocked = saving || uploads > 0;
  const [failed, setFailed] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(section);
  const close = () => {
    if (blocked) return;
    if (changed && !window.confirm('Tutup tanpa menyimpan perubahan section ini?')) return;
    onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const previousOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';
    const focusFirst = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLInputElement>('input:not([type="checkbox"]):not([type="file"])')?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFirst);
      window.removeEventListener('keydown', onKeyDown);
      window.document.body.style.overflow = previousOverflow;
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onMouseDown={event => { if (event.target === event.currentTarget) close(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cms-edit-title"
        aria-describedby="cms-edit-description"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white text-ink shadow-2xl sm:rounded-2xl"
      >
        <form className="flex max-h-[92dvh] flex-col" onSubmit={async event => {
          event.preventDefault();
          if (blocked) return;
          setSaving(true);
          setFailed(false);
          try { if (await onSave(draft)) onClose(); else setFailed(true); }
          finally { setSaving(false); }
        }}>
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line p-4 sm:p-5">
            <div>
              <h2 id="cms-edit-title" className="text-lg font-extrabold">Edit {sectionLabels[section.type]}</h2>
              <p id="cms-edit-description" className="mt-1 text-xs text-muted">Ubah judul, teks, gambar, dan isi bagian ini, lalu klik Simpan.</p>
            </div>
            <Button variant="secondary" size="sm" aria-label="Tutup form edit" disabled={blocked} onClick={close}>Tutup</Button>
          </div>
          <fieldset disabled={blocked} className="min-h-0 overflow-y-auto p-4 sm:p-5">
            <SectionEditor section={draft} onChange={setDraft} onUploadingChange={onUploadingChange} />
          </fieldset>
          <div className="shrink-0 space-y-3 border-t border-line bg-white p-4 sm:p-5">
            {failed && <p role="alert" className="whitespace-pre-wrap text-xs text-red-700">{notice || 'Belum berhasil menyimpan. Silakan coba lagi.'}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">{publishing ? 'Simpan akan memperbarui website publik.' : 'Disimpan sebagai draft; gunakan Publish untuk menayangkan.'}</p>
              <Button type="submit" disabled={blocked}>{saving ? 'Menyimpan…' : uploads > 0 ? 'Menunggu unggahan…' : 'Simpan'}</Button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    window.document.body
  );
}

function SectionEditor({ section, onChange, onUploadingChange }: { section: CmsSection; onChange: (section: CmsSection) => void; onUploadingChange: (uploading: boolean) => void }) {
  const config = section.config;
  const set = (key: string, value: unknown) => onChange({ ...section, config: { ...config, [key]: value } } as CmsSection);
  const itemKey = 'cards' in config ? 'cards' : 'items';
  const items = ('cards' in config ? config.cards : 'items' in config ? config.items : []) as Item[];
  const limit = section.type === 'CARDS' ? 12 : section.type === 'FAQ' ? 20 : section.type === 'FEATURES' ? 6 : section.type === 'FIELDS' ? 6 : section.type === 'STEPS' ? 8 : 24;
  const fields = { ...config } as Record<string, unknown>;
  if (section.type === 'CARDS') { delete fields.imageUrl; delete fields.altText; }
  if (!('imageUrl' in fields) && section.type === 'CTA') fields.imageUrl = '';
  if (!('altText' in fields) && section.type === 'CTA') fields.altText = '';
  if (section.type === 'VIDEO') fields.posterUrl = section.config.posterUrl || '';

  const pickConfigAsset = (key: string, asset: CmsMediaAsset) => {
    const next = { ...config, [key]: asset.url } as Record<string, unknown>;
    const currentAlt = 'altText' in config ? config.altText : '';
    if (!currentAlt) next.altText = asset.altText || asset.title || '';
    onChange({ ...section, config: next } as CmsSection);
  };

  const pickItemAsset = (index: number, key: string, asset: CmsMediaAsset) => {
    set(itemKey, items.map((entry, i) => {
      if (i !== index) return entry;
      const next: Item = { ...entry, [key]: asset.url };
      if (['CARDS', 'FIELDS', 'GALLERY'].includes(section.type) && !entry.altText) next.altText = asset.altText || asset.title || '';
      if (section.type === 'GALLERY' && !entry.caption) next.caption = asset.caption || asset.title || asset.altText || '';
      return next;
    }));
  };

  const itemFields = (item: Item) => {
    const next: Record<string, unknown> = { ...item };
    if (section.type === 'CARDS' || section.type === 'FIELDS' || section.type === 'GALLERY') {
      next.imageUrl = item.imageUrl || '';
      next.altText = item.altText || '';
    }
    if (section.type === 'GALLERY') next.caption = item.caption || '';
    return next;
  };

  return <div className="space-y-4">
    <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface-container/40 px-3 text-sm font-bold"><input type="checkbox" checked={section.isVisible} onChange={e => onChange({ ...section, isVisible: e.target.checked })} />Tampilkan section ini</label>
    <Fields value={fields} onChange={set} onPickAsset={pickConfigAsset} onUploadingChange={onUploadingChange} />
    {items.map((item, index) => <div key={item.id} className="space-y-3 rounded-xl border border-line p-3">
      <div className="flex items-center justify-between gap-2"><p className="text-xs font-extrabold uppercase tracking-wide text-muted">Item {index + 1}</p><label className="flex items-center gap-1.5 text-[11px] font-bold text-muted"><input type="checkbox" checked={item.isVisible !== false} onChange={e => set(itemKey, items.map((entry, i) => i === index ? { ...entry, isVisible: e.target.checked } : entry))} />Tampilkan</label></div>
      <Fields value={itemFields(item)} onChange={(key, value) => set(itemKey, items.map((entry, i) => i === index ? { ...entry, [key]: value } : entry))} onPickAsset={(key, asset) => pickItemAsset(index, key, asset)} onUploadingChange={onUploadingChange} />
      {['CARDS', 'FIELDS', 'GALLERY'].includes(section.type) && !item.imageUrl && <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">Gambar belum dipilih. Landing akan memakai placeholder sampai gambar diisi.</p>}
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" disabled={index === 0} onClick={() => set(itemKey, moveItem(items, index, index - 1))}>↑ Naik</Button><Button size="sm" variant="secondary" disabled={index === items.length - 1} onClick={() => set(itemKey, moveItem(items, index, index + 1))}>↓ Turun</Button><Button size="sm" variant="secondary" disabled={items.length >= limit} onClick={() => set(itemKey, [...items, { ...item, id: crypto.randomUUID() }])}>Duplikasi</Button><Button size="sm" variant="danger" disabled={items.length <= 1} onClick={() => { if (confirm('Hapus item ini?')) set(itemKey, items.filter(entry => entry.id !== item.id)); }}>Hapus</Button></div>
    </div>)}
    {items.length > 0 && <Button size="sm" variant="secondary" disabled={items.length >= limit} onClick={() => { const base = sectionTemplate(section.type).config; const fresh = 'cards' in base ? base.cards[0] : 'items' in base ? base.items[0] : null; if (fresh) set(itemKey, [...items, fresh]); }}>Tambah item</Button>}
  </div>;
}
