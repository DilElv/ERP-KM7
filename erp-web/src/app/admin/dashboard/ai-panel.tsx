'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

interface AiKeyRow {
  id: string;
  label: string;
  projectLabel: string | null;
  maskedKey: string;
  status: string;
  priority: number;
  cooldownUntil: string | null;
  failureCount: number;
  lastUsedAt: string | null;
  lastTestedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

interface AiSettings {
  enabled: boolean;
  dailyLimitPerPhone: number;
  primaryModel: string;
  fallbackModel: string;
}

interface UsageSummary {
  totals: {
    requests: number;
    success: number;
    fallback: number;
    errors: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
  };
  today: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  byDay: Array<{ date: string; requests: number; totalTokens: number; fallback: number }>;
  recent: Array<{
    id: string;
    model: string;
    keyLabel: string | null;
    phone: string | null;
    totalTokens: number;
    status: string;
    createdAt: string;
  }>;
}

const statusStyle: Record<string, string> = {
  ACTIVE: 'bg-secondary/15 text-secondary',
  COOLDOWN: 'bg-tertiary/15 text-tertiary',
  INVALID: 'bg-error/15 text-error',
  DISABLED: 'bg-surface-container-high text-on-surface-variant',
};

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('id-ID');
}

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function friendlyAiError(value: string): string {
  const text = value.toLowerCase();
  if (text.includes('401') || text.includes('api key not valid') || text.includes('invalid key')) return 'Key tidak valid. Buat key baru atau cek kembali project Google AI Studio.';
  if (text.includes('429') || text.includes('quota') || text.includes('rate limit')) return 'Kuota atau batas request tercapai. Tunggu cooldown atau gunakan project cadangan.';
  if (text.includes('403')) return 'Akses key ditolak. Pastikan API Gemini diaktifkan pada project terkait.';
  return 'Pengujian key belum berhasil. Klik Test setelah key dan project diperiksa.';
}

export default function AiPanel() {
  const [keys, setKeys] = useState<AiKeyRow[]>([]);
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [maxKeys, setMaxKeys] = useState(4);
  const [encryptionConfigured, setEncryptionConfigured] = useState(true);
  const [envFallbackConfigured, setEnvFallbackConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const [form, setForm] = useState({ label: '', projectLabel: '', apiKey: '' });
  const [settingsForm, setSettingsForm] = useState({
    enabled: true,
    dailyLimitPerPhone: 30,
    primaryModel: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-3.1-flash-lite',
  });

  const load = useCallback(async () => {
    try {
      const [keysRes, usageRes] = await Promise.all([
        fetch('/api/v1/admin/ai/keys', { cache: 'no-store' }),
        fetch('/api/v1/admin/ai/usage?days=7', { cache: 'no-store' }),
      ]);
      const keysData = await keysRes.json();
      const usageData = await usageRes.json();

      if (!keysRes.ok || !keysData.success) {
        throw new Error(keysData.message || 'Gagal memuat key AI.');
      }

      setKeys(keysData.keys ?? []);
      setMaxKeys(keysData.maxKeys ?? 4);
      setEncryptionConfigured(Boolean(keysData.encryptionConfigured));
      setEnvFallbackConfigured(Boolean(keysData.envFallbackConfigured));
      if (keysData.settings) {
        setSettings(keysData.settings);
        setSettingsForm({
          enabled: Boolean(keysData.settings.enabled),
          dailyLimitPerPhone: Number(keysData.settings.dailyLimitPerPhone ?? 30),
          primaryModel: keysData.settings.primaryModel ?? 'gemini-3.5-flash-lite',
          fallbackModel: keysData.settings.fallbackModel ?? 'gemini-3.1-flash-lite',
        });
      }
      if (usageData.success) setUsage(usageData.summary);
    } catch (err: any) {
      setNotice(err.message || 'Gagal memuat data AI.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeCount = useMemo(() => keys.filter((k) => k.status === 'ACTIVE').length, [keys]);
  const cooldownCount = useMemo(
    () => keys.filter((k) => k.status === 'COOLDOWN').length,
    [keys]
  );

  const addKey = async () => {
    if (!form.apiKey.trim()) {
      setNotice('API key wajib diisi.');
      return;
    }
    setBusy('add');
    setNotice('');
    try {
      const res = await fetch('/api/v1/admin/ai/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Gagal menyimpan key.');
      setForm({ label: '', projectLabel: '', apiKey: '' });
      setNotice(data.message || 'Key tersimpan.');
      await load();
    } catch (err: any) {
      setNotice(err.message || 'Gagal menyimpan key.');
    } finally {
      setBusy(null);
    }
  };

  const runAction = async (id: string, action: 'activate' | 'disable' | 'make_primary') => {
    setBusy(`${action}:${id}`);
    setNotice('');
    try {
      const res = await fetch(`/api/v1/admin/ai/keys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Gagal memperbarui key.');
      setNotice(data.message || 'Key diperbarui.');
      await load();
    } catch (err: any) {
      setNotice(err.message || 'Gagal memperbarui key.');
    } finally {
      setBusy(null);
    }
  };

  const testKey = async (id: string) => {
    setBusy(`test:${id}`);
    setNotice('');
    try {
      const res = await fetch(`/api/v1/admin/ai/keys/${id}/test`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Key tidak valid.');
      setNotice(data.message || 'Key valid.');
      await load();
    } catch (err: any) {
      setNotice(err.message || 'Gagal mengetes key.');
      await load();
    } finally {
      setBusy(null);
    }
  };

  const deleteKey = async (id: string, label: string) => {
    if (!window.confirm(`Hapus key "${label}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    setBusy(`delete:${id}`);
    setNotice('');
    try {
      const res = await fetch(`/api/v1/admin/ai/keys/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Gagal menghapus key.');
      setNotice(data.message || 'Key dihapus.');
      await load();
    } catch (err: any) {
      setNotice(err.message || 'Gagal menghapus key.');
    } finally {
      setBusy(null);
    }
  };

  const saveSettings = async () => {
    setBusy('settings');
    setNotice('');
    try {
      const res = await fetch('/api/v1/admin/ai/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsForm),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Gagal menyimpan pengaturan.');
      setSettings(data.settings);
      setNotice(data.message || 'Pengaturan AI disimpan.');
    } catch (err: any) {
      setNotice(err.message || 'Gagal menyimpan pengaturan.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-8 text-center text-sm text-on-surface-variant">
        Memuat pengaturan AI...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-on-surface">AI &amp; Kuota</h2>
            <p className="mt-1 text-xs text-on-surface-variant">
              Pool 1 key utama + 3 cadangan. Saat key kena limit, sistem otomatis pindah key,
              lalu turun ke model cadangan, lalu rule-based.
            </p>
          </div>
          <span className="rounded-full bg-tertiary/15 px-3 py-1 text-[10px] font-bold uppercase text-tertiary">
            Free Tier
          </span>
        </div>

        <div className="mt-4 rounded-xl border border-tertiary/30 bg-tertiary/10 p-3 text-[11px] leading-relaxed text-on-surface-variant">
          <strong className="text-tertiary">Catatan kuota:</strong> kuota free tier menempel ke
          Google Cloud project, bukan ke API key. Beberapa key dari project yang sama tetap berbagi
          kuota. Rotasi key berguna untuk failover, bukan untuk menambah kuota. Data free tier juga
          dapat digunakan Google untuk meningkatkan produk.
        </div>
        <details className="mt-3 rounded-xl border border-outline-variant/20 bg-white p-3 text-[11px] text-on-surface-variant">
          <summary className="cursor-pointer font-bold text-on-surface">Cara membuat API key Gemini</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-4 leading-relaxed"><li>Buka Google AI Studio dengan akun perusahaan.</li><li>Buat atau pilih Google Cloud project, lalu pilih <strong>Create API key</strong>.</li><li>Beri label key yang mudah dikenali, misalnya “KM7 Utama”.</li><li>Simpan key di sini lalu klik <strong>Test</strong> sebelum dijadikan Utama.</li></ol>
        </details>

        {!encryptionConfigured && (
          <div className="mt-3 rounded-xl border border-error/30 bg-error/10 p-3 text-[11px] text-error">
            Secret enkripsi belum diatur. Tambahkan <code>AI_KEY_ENCRYPTION_SECRET</code> di
            server sebelum menyimpan key.
          </div>
        )}
        {notice && (
          <div className="mt-3 rounded-xl bg-surface-container p-3 text-[11px] text-on-surface-variant">
            {notice}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4">
          <p className="text-[10px] font-bold uppercase text-on-surface-variant">Mode AI</p>
          <p className="mt-1 text-lg font-bold text-on-surface">
            {settings?.enabled ? 'Aktif' : 'Rule-based'}
          </p>
          <p className="text-[10px] text-on-surface-variant">{activeCount} key aktif</p>
        </div>
        <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4">
          <p className="text-[10px] font-bold uppercase text-on-surface-variant">Request Hari Ini</p>
          <p className="mt-1 text-lg font-bold text-on-surface">
            {formatNumber(usage?.today.requests ?? 0)}
          </p>
          <p className="text-[10px] text-on-surface-variant">
            {formatNumber(usage?.today.totalTokens ?? 0)} token
          </p>
        </div>
        <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4">
          <p className="text-[10px] font-bold uppercase text-on-surface-variant">Fallback 7 Hari</p>
          <p className="mt-1 text-lg font-bold text-on-surface">
            {formatNumber(usage?.totals.fallback ?? 0)}
          </p>
          <p className="text-[10px] text-on-surface-variant">
            {formatNumber(usage?.totals.success ?? 0)} sukses via AI
          </p>
        </div>
        <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4">
          <p className="text-[10px] font-bold uppercase text-on-surface-variant">Key Cooldown</p>
          <p className="mt-1 text-lg font-bold text-on-surface">{cooldownCount}</p>
          <p className="text-[10px] text-on-surface-variant">
            {envFallbackConfigured ? 'Env fallback tersedia' : 'Tanpa env fallback'}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-on-surface">API Key Pool</h3>
          <span className="text-[10px] font-bold uppercase text-on-surface-variant">
            {keys.length}/{maxKeys} key
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {keys.length === 0 && (
            <p className="rounded-xl border border-dashed border-outline-variant/30 p-5 text-center text-xs text-on-surface-variant">
              Belum ada key. Tambahkan key Gemini pertama sebagai key utama.
            </p>
          )}

          {keys.map((key) => (
            <div
              key={key.id}
              className="rounded-xl border border-outline-variant/20 bg-surface-container/40 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-on-surface">{key.label}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                        statusStyle[key.status] ?? statusStyle.DISABLED
                      }`}
                    >
                      {key.status}
                    </span>
                    <span className="rounded bg-surface-container-high px-2 py-0.5 text-[9px] font-bold uppercase text-on-surface-variant">
                      {key.priority === 0 ? 'Utama' : `Cadangan ${key.priority}`}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-on-surface-variant">{key.maskedKey}</p>
                  <p className="mt-1 text-[10px] text-on-surface-variant">
                    Project: {key.projectLabel || '—'} · Dipakai: {formatDateTime(key.lastUsedAt)} ·
                    Dites: {formatDateTime(key.lastTestedAt)}
                  </p>
                  {key.cooldownUntil && (
                    <p className="mt-1 text-[10px] text-tertiary">
                      Cooldown sampai {formatDateTime(key.cooldownUntil)}
                    </p>
                  )}
                  {key.lastError && (
                    <p className="mt-1 text-[10px] text-error">Perlu perhatian: {friendlyAiError(key.lastError)}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => testKey(key.id)}
                    disabled={busy !== null}
                    className="rounded-lg bg-surface-container px-2.5 py-1.5 text-[10px] font-bold text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
                  >
                    {busy === `test:${key.id}` ? 'Menguji...' : 'Test'}
                  </button>
                  {key.priority !== 0 && key.status !== 'DISABLED' && (
                    <button
                      onClick={() => runAction(key.id, 'make_primary')}
                      disabled={busy !== null}
                      className="rounded-lg bg-surface-container px-2.5 py-1.5 text-[10px] font-bold text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
                    >
                      Jadikan Utama
                    </button>
                  )}
                  {key.status === 'DISABLED' ? (
                    <button
                      onClick={() => runAction(key.id, 'activate')}
                      disabled={busy !== null}
                      className="rounded-lg bg-secondary px-2.5 py-1.5 text-[10px] font-bold text-on-secondary disabled:opacity-50"
                    >
                      Aktifkan
                    </button>
                  ) : (
                    <button
                      onClick={() => runAction(key.id, 'disable')}
                      disabled={busy !== null}
                      className="rounded-lg bg-surface-container px-2.5 py-1.5 text-[10px] font-bold text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
                    >
                      Nonaktifkan
                    </button>
                  )}
                  <button
                    onClick={() => deleteKey(key.id, key.label)}
                    disabled={busy !== null}
                    className="rounded-lg bg-error/10 px-2.5 py-1.5 text-[10px] font-bold text-error hover:bg-error/20 disabled:opacity-50"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-outline-variant/15 pt-4 lg:grid-cols-3">
          <div>
            <label className="text-[10px] font-bold uppercase text-on-surface-variant">Label</label>
            <input
              value={form.label}
              onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="Gemini Utama"
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-xs text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-on-surface-variant">
              Project Google
            </label>
            <input
              value={form.projectLabel}
              onChange={(e) => setForm((prev) => ({ ...prev, projectLabel: e.target.value }))}
              placeholder="km7-prod-1"
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-xs text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-on-surface-variant">API Key</label>
            <input
              type="password"
              value={form.apiKey}
              onChange={(e) => setForm((prev) => ({ ...prev, apiKey: e.target.value }))}
              placeholder="AIza..."
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-xs text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>
        </div>
        <button
          onClick={addKey}
          disabled={busy !== null || keys.length >= maxKeys || !encryptionConfigured}
          className="mt-3 rounded-lg bg-secondary px-4 py-2 text-xs font-bold text-on-secondary hover:bg-secondary/90 disabled:opacity-50"
        >
          {busy === 'add' ? 'Menyimpan...' : 'Tambah Key'}
        </button>
      </div>

      <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-5">
        <h3 className="font-bold text-on-surface">Pengaturan AI</h3>
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-4">
          <label className="flex items-center gap-2 rounded-xl bg-surface-container p-3 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={settingsForm.enabled}
              onChange={(e) =>
                setSettingsForm((prev) => ({ ...prev, enabled: e.target.checked }))
              }
            />
            Aktifkan AI
          </label>
          <div>
            <label className="text-[10px] font-bold uppercase text-on-surface-variant">
              Maks. AI / Pelanggan / Hari
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={settingsForm.dailyLimitPerPhone}
              onChange={(e) =>
                setSettingsForm((prev) => ({
                  ...prev,
                  dailyLimitPerPhone: Number(e.target.value),
                }))
              }
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-xs text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-on-surface-variant">
              Model Utama
            </label>
            <input
              value={settingsForm.primaryModel}
              onChange={(e) =>
                setSettingsForm((prev) => ({ ...prev, primaryModel: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-xs text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-on-surface-variant">
              Model Cadangan
            </label>
            <input
              value={settingsForm.fallbackModel}
              onChange={(e) =>
                setSettingsForm((prev) => ({ ...prev, fallbackModel: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-xs text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>
        </div>
        <button
          onClick={saveSettings}
          disabled={busy !== null}
          className="mt-3 rounded-lg bg-secondary px-4 py-2 text-xs font-bold text-on-secondary hover:bg-secondary/90 disabled:opacity-50"
        >
          {busy === 'settings' ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>

      <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-5">
        <h3 className="font-bold text-on-surface">Pemakaian Terakhir</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="text-[9px] uppercase text-on-surface-variant">
              <tr>
                <th className="pb-2 pr-3">Waktu</th>
                <th className="pb-2 pr-3">Model</th>
                <th className="pb-2 pr-3">Key</th>
                <th className="pb-2 pr-3">Nomor</th>
                <th className="pb-2 pr-3">Token</th>
                <th className="pb-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {(usage?.recent ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-on-surface-variant">
                    Belum ada pemakaian AI.
                  </td>
                </tr>
              )}
              {(usage?.recent ?? []).map((row) => (
                <tr key={row.id} className="border-t border-outline-variant/10">
                  <td className="py-2 pr-3 text-on-surface-variant">{formatDateTime(row.createdAt)}</td>
                  <td className="py-2 pr-3 font-mono text-on-surface">{row.model}</td>
                  <td className="py-2 pr-3 text-on-surface-variant">{row.keyLabel || '—'}</td>
                  <td className="py-2 pr-3 text-on-surface-variant">{row.phone || '—'}</td>
                  <td className="py-2 pr-3 text-on-surface">{formatNumber(row.totalTokens)}</td>
                  <td className="py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        row.status === 'SUCCESS'
                          ? 'bg-secondary/15 text-secondary'
                          : row.status === 'FALLBACK'
                            ? 'bg-tertiary/15 text-tertiary'
                            : 'bg-error/15 text-error'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
