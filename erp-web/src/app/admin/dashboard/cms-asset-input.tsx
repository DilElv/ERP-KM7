'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Input } from '@/components/ui';
import type { CmsMediaAsset } from './cms-media-library';

export default function CmsAssetInput({ value, onChange, onPick, onUploadingChange, kind = 'image', label = 'Gambar' }: {
  value: string;
  onChange: (url: string) => void;
  onPick?: (asset: CmsMediaAsset) => void;
  onUploadingChange?: (uploading: boolean) => void;
  kind?: 'image' | 'video';
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isVideo = kind === 'video';
  const callbacks = useRef({ onChange, onPick, onUploadingChange });
  callbacks.current = { onChange, onPick, onUploadingChange };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const upload = async (file: File) => {
    const allowed = isVideo ? ['video/mp4', 'video/webm'] : ['image/jpeg', 'image/png', 'image/webp'];
    setError('');
    if (!allowed.includes(file.type) || file.size > (isVideo ? 20 : 5) * 1024 * 1024) {
      setError(isVideo ? 'Pilih video MP4/WEBM maksimal 20 MB.' : 'Pilih gambar JPG, PNG, atau WEBP maksimal 5 MB.');
      return;
    }
    setBusy(true);
    callbacks.current.onUploadingChange?.(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('folder', 'landing');
      const response = await fetch('/api/v1/uploads', { method: 'POST', body: form });
      const uploaded = await response.json();
      if (!response.ok || !uploaded.success) throw Error(uploaded.message || 'Gagal mengunggah file.');
      const registration = await fetch('/api/v1/admin/cms/media', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: uploaded.url, provider: uploaded.provider, mimeType: file.type, sizeBytes: file.size, title: file.name.slice(0, 120), altText: '' }),
      });
      const registered = await registration.json();
      if (!registration.ok || !registered.success) throw Error(registered.message || 'Gagal menyimpan media.');
      if (!mounted.current) return;
      if (callbacks.current.onPick) callbacks.current.onPick(registered.asset);
      else callbacks.current.onChange(registered.asset.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengunggah file. Silakan coba lagi.');
    } finally { setBusy(false); callbacks.current.onUploadingChange?.(false); }
  };

  return <div className="space-y-2">
    {value && (isVideo
      ? <video src={value} controls preload="metadata" className="max-h-48 w-full rounded-xl border border-line bg-black object-contain" />
      : <img src={value} alt={`Pratinjau ${label.toLowerCase()}`} className="max-h-48 w-full rounded-xl border border-line bg-surface-container/40 object-contain" />)}
    <input ref={input} type="file" accept={isVideo ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'} aria-label={`Pilih ${label.toLowerCase()} dari perangkat`} className="hidden" disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file); }} />
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Mengunggah…' : isVideo ? (value ? 'Ganti video dari perangkat' : 'Pilih video dari perangkat') : (value ? 'Ganti gambar dari galeri' : 'Pilih gambar dari galeri')}</Button>
      {value && <Button variant="secondary" disabled={busy} onClick={() => onChange('')}>Lepas {isVideo ? 'video' : 'gambar'}</Button>}
    </div>
    <p role="status" className="text-[11px] text-muted">{busy ? 'File sedang diunggah dan akan langsung terpasang pada bagian ini.' : isVideo ? 'MP4/WEBM, maksimal 20 MB.' : 'Pilih foto dari galeri HP atau folder komputer. JPG/PNG/WEBP, maksimal 5 MB.'}</p>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    <details className="text-xs text-muted"><summary className="cursor-pointer">Gunakan tautan {isVideo ? 'video' : 'gambar'} (opsional)</summary><Input aria-label={`Tautan ${label.toLowerCase()}`} className="mt-2" disabled={busy} value={value} onChange={event => onChange(event.target.value)} /></details>
  </div>;
}
