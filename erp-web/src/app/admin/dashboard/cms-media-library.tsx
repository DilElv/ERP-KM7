'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Card, Field, Input } from '@/components/ui';

export type CmsMediaAsset = { id: string; url: string; title: string | null; altText: string | null; caption: string | null; mimeType: string; sizeBytes: number };

export default function CmsMediaLibrary({ onPick, kind = 'image' }: { onPick?: (asset: CmsMediaAsset) => void; kind?: 'image' | 'video' }) {
  const [assets, setAssets] = useState<CmsMediaAsset[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/v1/admin/cms/media?q=${encodeURIComponent(query)}&page=${page}&kind=${kind}`, { signal: controller.signal }).then(r => r.json()).then(data => {
      if (!data.success) throw Error(data.message || 'Gagal memuat media.');
      setAssets(data.media); setTotal(data.total);
    }).catch(error => { if (!controller.signal.aborted) setNotice(error.message); });
    return () => controller.abort();
  }, [query, page, refresh, kind]);
  const upload = async (files: File[]) => {
    setBusy(true);
    let count = 0;
    const errors: string[] = [];
    const allowed = kind === 'video' ? ['video/mp4', 'video/webm'] : ['image/jpeg', 'image/png', 'image/webp'];
    const max = kind === 'video' ? 20 * 1024 * 1024 : 5 * 1024 * 1024;
    for (const assetFile of files) {
      try {
        if (!allowed.includes(assetFile.type) || assetFile.size > max) throw Error(kind === 'video' ? 'MP4/WEBM maksimal 20 MB.' : 'JPG, PNG, WEBP maksimal 5 MB.');
        const form = new FormData(); form.append('file', assetFile); form.append('folder', 'landing');
        const uploaded = await fetch('/api/v1/uploads', { method: 'POST', body: form }).then(r => r.json());
        if (!uploaded.success) throw Error(uploaded.message);
        const registered = await fetch('/api/v1/admin/cms/media', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: uploaded.url, provider: uploaded.provider, mimeType: assetFile.type, sizeBytes: assetFile.size, title: assetFile.name.slice(0, 120), altText: '' }) }).then(r => r.json());
        if (!registered.success) throw Error(registered.message);
        count++;
      } catch (error) { errors.push(`${assetFile.name}: ${error instanceof Error ? error.message : 'Unggah gagal'}`); }
    }
    setNotice(`${count} ${kind === 'video' ? 'video' : 'gambar'} tersimpan. ${errors.join(' ')}`); setBusy(false); setRefresh(n => n + 1);
  };
  const save = async (asset: CmsMediaAsset) => {
    setBusy(true);
    try {
      const result = await fetch('/api/v1/admin/cms/media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: asset.id, title: asset.title || '', altText: asset.altText || '', caption: asset.caption || '' }) }).then(r => r.json());
      if (!result.success) throw Error(result.message);
      setNotice('Metadata tersimpan.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Gagal menyimpan.'); }
    finally { setBusy(false); }
  };
  const remove = async (asset: CmsMediaAsset) => {
    if (!confirm('Hapus referensi media ini?')) return;
    setBusy(true);
    try {
      const data = await fetch(`/api/v1/admin/cms/media?id=${encodeURIComponent(asset.id)}`, { method: 'DELETE' }).then(r => r.json());
      setNotice(data.message); if (data.success) setRefresh(n => n + 1);
    } catch { setNotice('Gagal menghapus media.'); }
    finally { setBusy(false); }
  };
  return <Card className="min-w-0 space-y-4 p-4"><h3 className="font-bold">Media Library</h3><p className="text-xs">{kind === 'video' ? 'MP4, WEBM • maksimal 20 MB. Video hanya untuk Admin.' : 'JPG, PNG, WEBP • maksimal 5 MB. Video tersedia di tab media video pada section VIDEO.'}</p><input ref={file} type="file" multiple={kind === 'image'} accept={kind === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'} className="hidden" onChange={e => { const files = Array.from(e.target.files || []); e.target.value = ''; void upload(files); }} /><Button disabled={busy} onClick={() => file.current?.click()}>{kind === 'video' ? 'Upload video' : 'Upload gambar'}</Button><Input aria-label="Cari media" placeholder="Cari judul, alt, caption" value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} /><p role="status" className="break-words text-xs">{notice}</p><div className="grid min-w-0 gap-3 sm:grid-cols-2">{assets.map(asset => <article key={asset.id} className="min-w-0 space-y-2 rounded-xl border p-3">{asset.mimeType.startsWith('video/') ? <video src={asset.url} controls preload="metadata" className="h-28 w-full rounded-lg bg-black object-contain" /> : <img src={asset.url} alt={asset.altText || asset.title || 'Media CMS'} loading="lazy" className="h-28 w-full rounded-lg object-cover" />}{(['title', 'altText', 'caption'] as const).map(key => <Field key={key} label={key}><Input value={asset[key] || ''} onChange={e => setAssets(current => current.map(a => a.id === asset.id ? { ...a, [key]: e.target.value } : a))} /></Field>)}<div className="flex flex-wrap gap-2">{onPick && <Button onClick={() => onPick(asset)}>Pilih</Button>}<Button disabled={busy} onClick={() => void save(asset)}>Simpan</Button><Button disabled={busy} variant="danger" onClick={() => void remove(asset)}>Hapus</Button></div></article>)}</div>{!assets.length && <p className="text-sm">Tidak ada media.</p>}<div className="flex flex-wrap items-center gap-2"><Button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Sebelumnya</Button><span className="text-xs">{page} / {Math.max(1, Math.ceil(total / 24))}</span><Button disabled={page * 24 >= total} onClick={() => setPage(p => p + 1)}>Berikutnya</Button></div></Card>;
}
