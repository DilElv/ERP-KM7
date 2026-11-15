'use client';
import { useEffect, useRef, useState } from 'react';
import { Button, Card, Field, Input, Textarea } from '@/components/ui';
import { globalCmsSchema, type GlobalCms } from '@/lib/cms/global';
import { moveItem } from '@/lib/cms/editor';
import CmsMediaLibrary from './cms-media-library';

type Revision = { version: number; savedAt: string; actor: string };

const fieldLabels: Record<string, string> = {
  brandName: 'Nama brand',
  logoUrl: 'URL logo',
  faviconUrl: 'URL favicon',
  footerDescription: 'Deskripsi footer',
  address: 'Alamat',
  phone: 'Telepon',
  whatsapp: 'Tautan WhatsApp',
  email: 'Email',
  instagram: 'Tautan Instagram',
  mapsUrl: 'Tautan Google Maps',
  operatingHours: 'Jam operasional',
  bookingLabel: 'Label tombol booking',
  bookingHref: 'Tautan tombol booking',
};

export default function CmsGlobalEditor() {
  const [document, setDocument] = useState<GlobalCms>(() => globalCmsSchema.parse({}));
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [published, setPublished] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const [picker, setPicker] = useState<'logo' | null>(null);
  const [loaded, setLoaded] = useState(false);
  const favicon = useRef<HTMLInputElement>(null);

  const load = async () => {
    const data = await fetch('/api/v1/admin/cms/global').then((r) => r.json());
    if (!data.success) throw Error('Gagal memuat global CMS.');
    setDocument(globalCmsSchema.parse(data.draft));
    setRevisions(Array.isArray(data.revisions) ? data.revisions.map((r: Revision) => ({ version: r.version, savedAt: r.savedAt, actor: r.actor })) : []);
    setPublished(Boolean(data.published));
    setLoaded(true);
  };

  useEffect(() => {
    void load().catch((error) => setNotice(error.message)).finally(() => setBusy(false));
  }, []);

  const save = async (publish: boolean) => {
    if (!loaded) { setNotice('Pengaturan belum berhasil dimuat. Muat ulang sebelum menyimpan.'); return; }
    const parsed = globalCmsSchema.safeParse(document);
    if (!parsed.success) { setNotice(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n')); return; }
    if (publish && !confirm('Publikasikan pengaturan global?')) return;
    setBusy(true);
    try {
      const data = await fetch('/api/v1/admin/cms/global', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document: parsed.data, publish }) }).then((r) => r.json());
      if (!data.success) throw Error(data.message);
      await load();
      setNotice(publish ? 'Global CMS published.' : 'Draft global tersimpan.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Gagal menyimpan.'); }
    finally { setBusy(false); }
  };

  const uploadFavicon = async (file: File) => {
    setBusy(true);
    setNotice('');
    try {
      const form = new FormData();
      form.append('file', file);
      const data = await fetch('/api/v1/admin/cms/favicon', { method: 'POST', body: form }).then((r) => r.json());
      if (!data.success) throw Error(data.message);
      setDocument((current) => ({ ...current, faviconUrl: data.url }));
      setNotice('Favicon tersimpan sebagai draft. Simpan lalu publish untuk menayangkan.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Gagal mengunggah favicon.'); }
    finally { setBusy(false); }
  };

  const restore = async (version: number) => {
    if (!confirm('Pulihkan revision ini ke draft? Konten publik tidak berubah sampai dipublish.')) return;
    setBusy(true);
    try {
      const data = await fetch('/api/v1/admin/cms/global/rollback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version }) }).then((r) => r.json());
      if (!data.success) throw Error(data.message);
      setDocument(globalCmsSchema.parse(data.document));
      setNotice(data.message);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Gagal memulihkan revision.'); }
    finally { setBusy(false); }
  };

  const setLink = (location: 'header' | 'footer', index: number, key: 'label' | 'href', value: string) => {
    setDocument((current) => ({ ...current, [location]: current[location].map((link, i) => i === index ? { ...link, [key]: value } : link) }));
  };

  return <Card className="p-4"><fieldset disabled={busy} className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold">Identitas & Navigasi Landing</h2><p className="mt-1 text-xs text-muted">Logo, kontak, jam operasional, tombol booking, dan menu header/footer.</p></div><span className="text-xs">{published ? 'Pengaturan published aktif' : 'Belum pernah dipublish — fallback digunakan'}</span></div>
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">Perubahan di tab ini baru tampil di landing setelah klik <strong>Publish ke landing</strong>. Tombol “Simpan draft” hanya menyimpan tanpa menayangkan.</p>
    <div className="grid gap-3 md:grid-cols-2">
      {Object.entries(document).filter(([, value]) => typeof value === 'string').map(([key, value]) => <Field key={key} label={fieldLabels[key] || key}>{key === 'footerDescription' || key === 'operatingHours' ? <Textarea value={String(value)} onChange={(e) => setDocument((d) => ({ ...d, [key]: e.target.value }))} /> : <Input value={String(value)} onChange={(e) => setDocument((d) => ({ ...d, [key]: e.target.value }))} />}</Field>)}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={() => setPicker(picker === 'logo' ? null : 'logo')}>Pilih logo</Button>
      <input ref={favicon} type="file" accept=".ico,.png,.svg,image/x-icon,image/png,image/svg+xml" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void uploadFavicon(file); }} />
      <Button onClick={() => favicon.current?.click()}>Upload favicon (ICO/PNG/SVG)</Button>
      {document.faviconUrl && <span className="text-xs">Favicon: {document.faviconUrl.split('/').pop()}</span>}
    </div>
    {picker === 'logo' && <CmsMediaLibrary onPick={(asset) => { setDocument((d) => ({ ...d, logoUrl: asset.url })); setPicker(null); }} />}
    {(['header', 'footer'] as const).map((location) => <div key={location} className="space-y-2">
      <h3 className="font-bold">Navigasi {location}</h3>
      {document[location].map((link, index) => <div key={index} className="flex flex-wrap items-center gap-2">
        <Input aria-label={`Label navigasi ${location} ${index + 1}`} value={link.label} onChange={(e) => setLink(location, index, 'label', e.target.value)} />
        <Input aria-label={`URL navigasi ${location} ${index + 1}`} value={link.href} onChange={(e) => setLink(location, index, 'href', e.target.value)} />
        <Button aria-label="Naik" disabled={index === 0} onClick={() => setDocument((d) => ({ ...d, [location]: moveItem(d[location], index, index - 1) }))}>↑</Button>
        <Button aria-label="Turun" disabled={index === document[location].length - 1} onClick={() => setDocument((d) => ({ ...d, [location]: moveItem(d[location], index, index + 1) }))}>↓</Button>
        <Button variant="danger" onClick={() => { if (confirm('Hapus navigasi?')) setDocument((d) => ({ ...d, [location]: d[location].filter((_, i) => i !== index) })); }}>Hapus</Button>
      </div>)}
      <Button onClick={() => setDocument((d) => ({ ...d, [location]: [...d[location], { label: '', href: '/' }] }))}>Tambah tautan</Button>
    </div>)}
    <p role="status" className="whitespace-pre-wrap text-xs">{notice}</p>
    <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void save(false)}>Simpan draft</Button><Button onClick={() => void save(true)}>Publish ke landing</Button></div>
    <div className="border-t border-line pt-3">
      <h3 className="font-bold">Revision global</h3>
      {revisions.length === 0 ? <p className="mt-2 text-xs">Belum ada revision. Revision dibuat saat draft berubah.</p> : <ul className="mt-2 space-y-2">{revisions.map((revision) => <li key={revision.version} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-xs"><span>{new Date(revision.savedAt).toLocaleString('id-ID')} · {revision.actor || 'Admin'}</span><Button onClick={() => void restore(revision.version)}>Pulihkan</Button></li>)}</ul>}
    </div>
  </fieldset></Card>;
}
