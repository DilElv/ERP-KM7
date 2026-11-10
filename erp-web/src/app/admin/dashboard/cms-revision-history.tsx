'use client';

import { useEffect, useState } from 'react';
import { Button, Card, SectionHeader } from '@/components/ui';

type Revision = { id: string; version: number; createdAt: string; note: string | null };
const pages = ['home', 'about', 'facilities', 'location', 'reviews'] as const;

export default function CmsRevisionHistory() {
  const [key, setKey] = useState<(typeof pages)[number]>('home');
  const [items, setItems] = useState<Revision[]>([]);
  const [notice, setNotice] = useState('');
  const load = () => fetch(`/api/v1/admin/cms/pages/${key}/draft`).then((r) => r.json()).then((data) => setItems(data.page?.revisions || [])).catch(() => setNotice('Gagal memuat revision.'));
  useEffect(() => { load(); }, [key]);
  const rollback = async (version: number) => {
    if (!confirm(`Pulihkan revision ${version} ke draft? Konten publik tidak berubah hingga Publish.`)) return;
    const response = await fetch(`/api/v1/admin/cms/pages/${key}/rollback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version }) });
    const data = await response.json(); setNotice(data.message || 'Revision dipulihkan.');
  };
  return <Card className="p-4 sm:p-5"><SectionHeader eyebrow="Version history" title="Revision & Rollback" description="Rollback hanya mengembalikan draft; konten publik tetap aman sampai dipublish ulang." icon="history" action={<select value={key} onChange={(e) => setKey(e.target.value as typeof key)} className="rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink">{pages.map((page) => <option key={page}>{page}</option>)}</select>} />{notice && <p className="mt-3 rounded-lg bg-surface-container px-3 py-2 text-xs text-muted">{notice}</p>}<div className="mt-4 space-y-2">{items.length ? items.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2"><span><b className="text-xs text-ink">Versi {item.version}</b><small className="ml-2 text-[11px] text-muted">{new Date(item.createdAt).toLocaleString('id-ID')}</small></span><Button size="sm" variant="secondary" onClick={() => void rollback(item.version)}>Pulihkan</Button></div>) : <p className="text-xs text-muted">Belum ada revision yang dipublikasikan.</p>}</div></Card>;
}
