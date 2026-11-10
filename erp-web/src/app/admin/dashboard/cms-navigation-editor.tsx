'use client';

import { useEffect, useState } from 'react';
import { Button, Card, Input, SectionHeader } from '@/components/ui';

type NavItem = { id?: string; location: 'HEADER' | 'FOOTER'; label: string; href: string; isActive: boolean };
const blank = (location: NavItem['location']): NavItem => ({ location, label: '', href: '/', isActive: true });

export default function CmsNavigationEditor() {
  const [items, setItems] = useState<NavItem[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch('/api/v1/admin/cms/navigation').then((r) => r.json()).then((data) => data.success && setItems(data.items)).catch(() => setNotice('Gagal memuat navigasi.')); }, []);
  const change = (index: number, patch: Partial<NavItem>) => setItems((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  const save = async () => { setBusy(true); const res = await fetch('/api/v1/admin/cms/navigation', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) }); const data = await res.json(); setBusy(false); setNotice(data.message || 'Navigasi tersimpan.'); };
  return <Card className="p-4 sm:p-5"><SectionHeader eyebrow="Global" title="Navigasi Header & Footer" description="Gunakan rute internal atau URL https. Perubahan tampil pada website publik setelah disimpan." icon="menu" action={<Button size="sm" disabled={busy} onClick={() => void save()}>Simpan navigasi</Button>} />{notice && <p className="mt-3 rounded-lg bg-surface-container px-3 py-2 text-xs text-muted">{notice}</p>}<div className="mt-4 grid gap-4 lg:grid-cols-2">{(['HEADER', 'FOOTER'] as const).map((location) => <div key={location} className="rounded-xl border border-line p-3"><div className="flex items-center justify-between"><h3 className="text-xs font-extrabold text-ink">{location === 'HEADER' ? 'Header' : 'Footer'}</h3><Button size="sm" variant="secondary" onClick={() => setItems((current) => [...current, blank(location)])}>Tambah</Button></div><div className="mt-3 space-y-2">{items.map((item, index) => item.location === location && <div key={item.id || `${location}-${index}`} className="grid grid-cols-[1fr_1fr_auto] gap-2"><Input value={item.label} placeholder="Label" onChange={(e) => change(index, { label: e.target.value })} /><Input value={item.href} placeholder="/halaman" onChange={(e) => change(index, { href: e.target.value })} /><button type="button" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} className="rounded-lg px-2 text-error hover:bg-error-container" aria-label="Hapus navigasi"><span className="material-symbols-outlined text-[18px]">delete</span></button></div>)}</div></div>)}</div></Card>;
}
