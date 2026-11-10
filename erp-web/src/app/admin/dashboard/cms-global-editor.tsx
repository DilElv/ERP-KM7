'use client';
import { useEffect, useState } from 'react';
import { Button, Card, Field, Input } from '@/components/ui';
import { globalCmsSchema, type GlobalCms } from '@/lib/cms/global';
import CmsMediaLibrary from './cms-media-library';

export default function CmsGlobalEditor() {
  const [document, setDocument] = useState<GlobalCms>(() => globalCmsSchema.parse({}));
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const [picker, setPicker] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { void fetch('/api/v1/admin/cms/global').then(r => r.json()).then(data => { if (!data.success) throw Error('Gagal memuat global CMS.'); setDocument(globalCmsSchema.parse(data.draft)); setLoaded(true); }).catch(error => setNotice(error.message)).finally(() => setBusy(false)); }, []);
  const save = async (publish: boolean) => {
    if (!loaded) { setNotice('Pengaturan belum berhasil dimuat. Muat ulang sebelum menyimpan.'); return; }
    const parsed = globalCmsSchema.safeParse(document);
    if (!parsed.success) { setNotice(parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('\n')); return; }
    if (publish && !confirm('Publikasikan pengaturan global?')) return;
    setBusy(true);
    try {
      const data = await fetch('/api/v1/admin/cms/global', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document: parsed.data, publish }) }).then(r => r.json());
      if (!data.success) throw Error(data.message);
      setNotice(publish ? 'Global CMS published.' : 'Draft global tersimpan.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Gagal menyimpan.'); }
    finally { setBusy(false); }
  };
  return <Card className="p-4"><fieldset disabled={busy} className="space-y-4"><h2 className="font-bold">Global CMS</h2><p className="text-xs">Field kosong memakai fallback existing. Navigasi kosong memakai navigasi existing.</p><div className="grid gap-3 md:grid-cols-2">{Object.entries(document).filter(([, value]) => typeof value === 'string').map(([key, value]) => <Field key={key} label={key}><Input value={String(value)} onChange={e => setDocument(d => ({ ...d, [key]: e.target.value }))} /></Field>)}</div><Button onClick={() => setPicker(!picker)}>Pilih logo</Button>{picker && <CmsMediaLibrary onPick={asset => { setDocument(d => ({ ...d, logoUrl: asset.url })); setPicker(false); }} />}{(['header', 'footer'] as const).map(location => <div key={location} className="space-y-2"><h3 className="font-bold">Navigasi {location}</h3>{document[location].map((link, index) => <div key={index} className="flex flex-wrap gap-2"><Input aria-label="Label navigasi" value={link.label} onChange={e => setDocument(d => ({ ...d, [location]: d[location].map((v, i) => i === index ? { ...v, label: e.target.value } : v) }))} /><Input aria-label="URL navigasi" value={link.href} onChange={e => setDocument(d => ({ ...d, [location]: d[location].map((v, i) => i === index ? { ...v, href: e.target.value } : v) }))} /><Button variant="danger" onClick={() => { if (confirm('Hapus navigasi?')) setDocument(d => ({ ...d, [location]: d[location].filter((_, i) => i !== index) })); }}>Hapus</Button></div>)}<Button onClick={() => setDocument(d => ({ ...d, [location]: [...d[location], { label: '', href: '/' }] }))}>Tambah tautan</Button></div>)}<p role="status" className="whitespace-pre-wrap text-xs">{notice}</p><div className="flex gap-2"><Button onClick={() => void save(false)}>Simpan draft global</Button><Button onClick={() => void save(true)}>Publish global</Button></div></fieldset></Card>;
}
