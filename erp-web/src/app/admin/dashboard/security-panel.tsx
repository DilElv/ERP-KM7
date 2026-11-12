'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';

export default function SecurityPanel() {
  const [status, setStatus] = useState<{ enabled: boolean; backupCodesRemaining: number } | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [scope, setScope] = useState<'self' | 'all'>('self');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/admin/security/2fa', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) setStatus({ enabled: data.enabled, backupCodesRemaining: data.backupCodesRemaining });
    } catch (err: any) {
      setError(`Gagal memuat status 2FA: ${err.message}`);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: unknown) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/v1/admin/security/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      return data;
    } finally {
      setBusy(false);
    }
  };

  const startSetup = async () => {
    try {
      const data = await post({ action: 'setup' });
      setSetup({ secret: data.secret, otpauthUrl: data.otpauthUrl });
      setNotice(data.message);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const data = await post({ action: 'verify', code });
      setBackupCodes(data.backupCodes as string[]);
      setNotice(data.message);
      setSetup(null);
      setCode('');
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const disable = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!window.confirm('Nonaktifkan 2FA untuk akun ini?')) return;
    try {
      const data = await post({ action: 'disable', password });
      setNotice(data.message);
      setPassword('');
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const revoke = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!window.confirm(scope === 'all' ? 'Putuskan sesi SEMUA pengguna?' : 'Putuskan sesi Anda di semua perangkat?')) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/v1/admin/security/revoke-sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, password, confirm }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setNotice(data.message);
      setPassword('');
      setConfirm('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordBusy(true);
    setPasswordNotice('');
    setPasswordError('');
    try {
      const res = await fetch('/api/v1/admin/security/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(passwordForm),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Gagal mengubah password.');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordNotice(data.message);
      window.setTimeout(() => {
        void signOut({ callbackUrl: '/login' });
      }, 1600);
    } catch (err: any) {
      setPasswordError(err.message);
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-xl border border-outline-variant/20 bg-white p-4 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-on-surface">Ganti Password</h3>
          <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-bold text-on-surface-variant">
            AKUN SAYA
          </span>
        </div>
        <p className="mt-1 text-[11px] text-on-surface-variant">
          Gunakan password yang kuat dan belum pernah dipakai. Setelah berhasil, semua sesi lama diputus dan Anda
          diarahkan login ulang.
        </p>
        <form onSubmit={changePassword} className="mt-3 grid gap-2 sm:grid-cols-3">
          <input
            required
            type="password"
            autoComplete="current-password"
            value={passwordForm.currentPassword}
            onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
            placeholder="Password lama"
            className="rounded-lg border border-outline-variant/40 px-3 py-2 text-xs"
          />
          <input
            required
            minLength={8}
            maxLength={200}
            type="password"
            autoComplete="new-password"
            value={passwordForm.newPassword}
            onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
            placeholder="Password baru (min. 8 karakter)"
            className="rounded-lg border border-outline-variant/40 px-3 py-2 text-xs"
          />
          <input
            required
            minLength={8}
            maxLength={200}
            type="password"
            autoComplete="new-password"
            value={passwordForm.confirmPassword}
            onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
            placeholder="Ulangi password baru"
            className="rounded-lg border border-outline-variant/40 px-3 py-2 text-xs"
          />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
            <button
              type="submit"
              disabled={passwordBusy}
              className="rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary disabled:opacity-50"
            >
              {passwordBusy ? 'Menyimpan…' : 'Simpan Password Baru'}
            </button>
            <span className="text-[11px] text-on-surface-variant">Minimal 8 karakter.</span>
          </div>
        </form>
        {passwordNotice && <p className="mt-2 text-xs font-semibold text-secondary">{passwordNotice}</p>}
        {passwordError && <p className="mt-2 text-xs font-semibold text-error">{passwordError}</p>}
      </div>

      <div className="rounded-xl border border-outline-variant/20 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-on-surface">Autentikasi Dua Faktor (2FA)</h3>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${status?.enabled ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container text-on-surface-variant'}`}>
            {status?.enabled ? 'AKTIF' : 'NONAKTIF'}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-on-surface-variant">
          Gunakan aplikasi authenticator (Google Authenticator/Authy). Login akun ber-2FA wajib email+password+kode.
        </p>

        {!status?.enabled && !setup && (
          <button onClick={() => void startSetup()} disabled={busy} className="mt-3 rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary disabled:opacity-50">
            Mulai Setup 2FA
          </button>
        )}

        {setup && (
          <div className="mt-3 space-y-2">
            <p className="text-[11px] text-on-surface-variant">Masukkan secret ini ke aplikasi authenticator, atau buka tautan otpauth:</p>
            <code className="block break-all rounded-lg bg-surface-container p-2 text-[11px]">{setup.secret}</code>
            <a href={setup.otpauthUrl} className="block break-all text-[11px] font-semibold text-primary underline">Buka tautan otpauth</a>
            <form onSubmit={verify} className="flex gap-2">
              <input required inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode 6 digit" className="min-w-0 flex-1 rounded-lg border border-outline-variant/40 px-3 py-2 text-xs" />
              <button type="submit" disabled={busy} className="rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary disabled:opacity-50">Aktifkan</button>
            </form>
          </div>
        )}

        {status?.enabled && (
          <div className="mt-3 space-y-2">
            <p className="text-[11px] text-on-surface-variant">Kode cadangan tersisa: <strong>{status.backupCodesRemaining}</strong></p>
            <form onSubmit={disable} className="flex gap-2">
              <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password untuk menonaktifkan" className="min-w-0 flex-1 rounded-lg border border-outline-variant/40 px-3 py-2 text-xs" />
              <button type="submit" disabled={busy} className="rounded-lg bg-error-container px-3 py-2 text-xs font-bold text-on-error-container disabled:opacity-50">Nonaktifkan</button>
            </form>
          </div>
        )}

        {backupCodes.length > 0 && (
          <div className="mt-3 rounded-lg border border-secondary/40 bg-secondary-container/30 p-3">
            <p className="text-[11px] font-bold text-on-secondary-container">Simpan kode cadangan ini (hanya tampil sekali):</p>
            <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px]">
              {backupCodes.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-outline-variant/20 bg-white p-4">
        <h3 className="text-sm font-bold text-on-surface">Kebijakan Sesi</h3>
        <p className="mt-1 text-[11px] text-on-surface-variant">
          Putuskan semua perangkat yang masih login. Token lama akan ditolak; pengguna harus login ulang.
        </p>
        <form onSubmit={revoke} className="mt-3 space-y-2">
          <select value={scope} onChange={(e) => setScope(e.target.value as 'self' | 'all')} className="w-full rounded-lg border border-outline-variant/40 px-3 py-2 text-xs">
            <option value="self">Akun saya saja</option>
            <option value="all">Semua pengguna (admin & karyawan)</option>
          </select>
          {scope === 'all' && (
            <input required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder='Ketik "PUTUSKAN SEMUA"' className="w-full rounded-lg border border-outline-variant/40 px-3 py-2 text-xs" />
          )}
          <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password admin" className="w-full rounded-lg border border-outline-variant/40 px-3 py-2 text-xs" />
          <button type="submit" disabled={busy} className="rounded-lg bg-error-container px-3 py-2 text-xs font-bold text-on-error-container disabled:opacity-50">
            Putuskan Sesi
          </button>
        </form>
      </div>
    </div>
  );
}
