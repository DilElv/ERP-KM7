'use client';

import { useEffect, useState } from 'react';

type Section = 'GALLERY' | 'FACILITY';
type Media = { id: string; section: Section; title: string; subtitle: string | null; imageUrl: string; altText: string | null; sortOrder: number; isActive: boolean };
const emptyMedia = { section: 'GALLERY' as Section, title: '', subtitle: '', imageUrl: '', altText: '', sortOrder: 0 };

export default function LandingCmsPanel() {
  const [settings, setSettings] = useState({ logoUrl: '', heroImageUrl: '', heroBadge: '', heroTitle: '', heroDescription: '', pageBackgroundUrl: '' });
  const [media, setMedia] = useState<Media[]>([]);
  const [form, setForm] = useState(emptyMedia);
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [cmsRes, mediaRes] = await Promise.all([fetch('/api/v1/admin/landing'), fetch('/api/v1/admin/landing/media')]);
    const cms = await cmsRes.json(); const list = await mediaRes.json();
    if (cms.success) setSettings({ logoUrl: cms.cms.logoUrl || '', heroImageUrl: cms.cms.heroImageUrl || '', heroBadge: cms.cms.heroBadge || '', heroTitle: cms.cms.heroTitle || '', heroDescription: cms.cms.heroDescription || '', pageBackgroundUrl: cms.cms.pageBackgroundUrl || '' });
    if (list.success) setMedia(list.media);
  };
  useEffect(() => { void load(); }, []);

  const upload = async (file: File) => {
    const fd = new FormData(); fd.append('file', file); fd.append('folder', 'landing');
    const res = await fetch('/api/v1/uploads', { method: 'POST', body: fd }); const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Unggahan gagal.');
    return data.url as string;
  };
  const saveSettings = async () => {
    setBusy(true); setNotice('');
    const res = await fetch('/api/v1/admin/landing', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ landing_logo_url: settings.logoUrl, landing_hero_image_url: settings.heroImageUrl, landing_hero_badge: settings.heroBadge, landing_hero_title: settings.heroTitle, landing_hero_description: settings.heroDescription, landing_page_background_url: settings.pageBackgroundUrl }) });
    const data = await res.json(); setNotice(data.message || 'Pengaturan tersimpan.'); setBusy(false); if (data.success) await load();
  };
  const saveMedia = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setNotice('');
    const res = await fetch('/api/v1/admin/landing/media', { method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editing ? { id: editing, ...form } : form) });
    const data = await res.json(); setNotice(data.message || (data.success ? 'Media tersimpan.' : 'Gagal menyimpan.')); setBusy(false);
    if (data.success) { setForm(emptyMedia); setEditing(null); await load(); }
  };
  const remove = async (id: string) => { if (!confirm('Hapus media ini dari landing?')) return; const res = await fetch(`/api/v1/admin/landing/media?id=${encodeURIComponent(id)}`, { method: 'DELETE' }); const data = await res.json(); setNotice(data.message || 'Media dihapus.'); if (data.success) await load(); };

  const fileInput = (onDone: (url: string) => void) => <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { setBusy(true); onDone(await upload(file)); setNotice('Gambar berhasil diunggah.'); } catch (err: any) { setNotice(err.message); } finally { setBusy(false); } }} className="text-[11px] text-on-surface-variant" />;

  return <div className="space-y-5">
    <div className="rounded-2xl border border-outline-variant bg-white p-4 sm:p-5"><div className="flex gap-3"><span className="material-symbols-outlined text-secondary">palette</span><div><h2 className="font-extrabold text-on-surface">CMS Landing Page</h2><p className="mt-1 text-xs text-on-surface-variant">Kelola aset milik KM7. Gunakan Google Maps hanya sebagai peta, bukan sebagai sumber foto promosi.</p></div></div></div>
    {notice && <p className="rounded-lg bg-surface-container px-3 py-2 text-xs text-on-surface-variant">{notice}</p>}
    <section className="rounded-2xl border border-outline-variant bg-white p-4 sm:p-5"><h3 className="font-bold text-on-surface">Brand, Hero & Background</h3><div className="mt-4 grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold">Logo URL<input value={settings.logoUrl} onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold">Upload logo{fileInput((url) => setSettings({ ...settings, logoUrl: url }))}</label><label className="text-xs font-semibold">Hero image URL<input value={settings.heroImageUrl} onChange={(e) => setSettings({ ...settings, heroImageUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold">Upload hero image{fileInput((url) => setSettings({ ...settings, heroImageUrl: url }))}</label><label className="text-xs font-semibold">Background halaman URL<input value={settings.pageBackgroundUrl} onChange={(e) => setSettings({ ...settings, pageBackgroundUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold">Upload background halaman{fileInput((url) => setSettings({ ...settings, pageBackgroundUrl: url }))}</label><label className="text-xs font-semibold">Hero badge<input value={settings.heroBadge} onChange={(e) => setSettings({ ...settings, heroBadge: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold">Hero title<input value={settings.heroTitle} onChange={(e) => setSettings({ ...settings, heroTitle: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold md:col-span-2">Hero description<textarea value={settings.heroDescription} onChange={(e) => setSettings({ ...settings, heroDescription: e.target.value })} className="mt-1 min-h-20 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label></div><button disabled={busy} onClick={saveSettings} className="mt-4 rounded-lg bg-secondary px-4 py-2 text-xs font-bold text-on-secondary disabled:opacity-50">Simpan Brand & Background</button></section>
    <section className="rounded-2xl border border-outline-variant bg-white p-4 sm:p-5"><h3 className="font-bold text-on-surface">Media Fasilitas & Galeri</h3><form onSubmit={saveMedia} className="mt-4 grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold">Penempatan<select value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value as Section })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs"><option value="GALLERY">Galeri</option><option value="FACILITY">Fasilitas</option></select></label><label className="text-xs font-semibold">Judul<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold">Keterangan<input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold">Urutan<input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold md:col-span-2">Alt text<input value={form.altText} onChange={(e) => setForm({ ...form, altText: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold md:col-span-2">Gambar URL<input required value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs" /></label><label className="text-xs font-semibold md:col-span-2">Upload gambar{fileInput((url) => setForm({ ...form, imageUrl: url }))}</label><div className="flex gap-2 md:col-span-2"><button disabled={busy} className="rounded-lg bg-secondary px-4 py-2 text-xs font-bold text-on-secondary disabled:opacity-50">{editing ? 'Simpan Media' : 'Tambah Media'}</button>{editing && <button type="button" onClick={() => { setEditing(null); setForm(emptyMedia); }} className="rounded-lg border border-outline-variant px-4 py-2 text-xs font-bold">Batal</button>}</div></form></section>
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{media.map((item) => <article key={item.id} className="overflow-hidden rounded-xl border border-outline-variant bg-white"><img src={item.imageUrl} alt={item.altText || item.title} className="h-32 w-full object-cover" /><div className="p-3"><p className="text-[10px] font-bold uppercase text-secondary">{item.section}</p><p className="mt-1 text-sm font-bold">{item.title}</p><div className="mt-3 flex gap-2"><button onClick={() => { setEditing(item.id); setForm({ section: item.section, title: item.title, subtitle: item.subtitle || '', imageUrl: item.imageUrl, altText: item.altText || '', sortOrder: item.sortOrder }); }} className="text-xs font-bold text-secondary">Edit</button><button onClick={() => void remove(item.id)} className="text-xs font-bold text-error">Hapus</button></div></div></article>)}</section>
  </div>;
}
