'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';

type LoginMode = 'PASSWORD' | 'OTP';
type OtpStep = 'PHONE' | 'CODE';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<LoginMode>('PASSWORD');
  const [step, setStep] = useState<OtpStep>('PHONE');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    fetch('/api/auth/providers')
      .then((res) => res.json())
      .then((providers) => setGoogleEnabled(Boolean(providers?.google)))
      .catch(() => setGoogleEnabled(false));
  }, []);

  const safeNextPath = (value: string | null): string | null => {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
    return value;
  };

  const finishLogin = async () => {
    const explicitNext = safeNextPath(new URLSearchParams(window.location.search).get('next'));
    if (explicitNext) {
      router.push(explicitNext);
    } else {
      const session = await fetch('/api/auth/session')
        .then((r) => r.json())
        .catch(() => null);
      const role = session?.user?.role;
      router.push(
        role === 'ADMIN'
          ? '/admin/dashboard'
          : role === 'EMPLOYEE'
            ? '/employee/portal'
            : '/jadwal-tarif'
      );
    }
    router.refresh();
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await signIn('credentials', { phone, password, redirect: false });
      if (res?.error) {
        setError('Nomor atau password salah.');
        return;
      }
      await finishLogin();
    } catch (err: any) {
      setError(`Gagal login: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.message || 'Gagal mengirim OTP.');
        return;
      }
      setMessage(data.message);
      setDevCode(data.devCode ?? null);
      setStep('CODE');
    } catch (err: any) {
      setError(`Gagal menghubungi server: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await signIn('credentials', { phone, code, redirect: false });
      if (res?.error) {
        setError('Kode OTP salah atau sudah kedaluwarsa.');
        return;
      }
      await finishLogin();
    } catch (err: any) {
      setError(`Gagal login: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const next = safeNextPath(new URLSearchParams(window.location.search).get('next'));
      await signIn('google', { callbackUrl: next || '/admin/dashboard' });
    } catch {
      setError('Login Google gagal dimulai. Coba lagi.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-surface flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs text-on-surface-variant hover:text-secondary transition-colors mb-6"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Kembali ke beranda
        </Link>

        <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-secondary-container text-on-secondary-container flex items-center justify-center">
              <span className="material-symbols-outlined">sports_soccer</span>
            </div>
            <div>
              <h1 className="font-bold text-lg text-on-surface tracking-tight">Masuk KM7 ERP</h1>
              <p className="text-xs text-on-surface-variant">
                Login aman tanpa bergantung pada WhatsApp
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-surface-container p-1">
            {([
              { key: 'PASSWORD', label: 'Password' },
              { key: 'OTP', label: 'OTP WhatsApp' },
            ] as const).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setMode(item.key);
                  setError('');
                  setMessage('');
                  setDevCode(null);
                }}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  mode === item.key
                    ? 'bg-secondary text-on-secondary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {googleEnabled && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full rounded-xl border border-outline-variant/30 bg-surface-container px-4 py-2.5 text-sm font-bold text-on-surface transition-colors hover:border-secondary/50 disabled:opacity-50"
              >
                Masuk dengan Google <span className="font-normal text-on-surface-variant">(khusus staf)</span>
              </button>
              <p className="text-center text-[11px] text-on-surface-variant">
                Hanya email staf yang telah didaftarkan Admin yang dapat memakai Google Sign-In.
              </p>
            </div>
          )}

          {mode === 'PASSWORD' ? (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  Nomor WhatsApp
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812xxxxxxx"
                  autoFocus
                  className="w-full bg-surface-container border border-outline-variant/30 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password akun"
                  className="w-full bg-surface-container border border-outline-variant/30 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>

              {error && <p className="text-xs text-error">{error}</p>}

              <button
                type="submit"
                disabled={loading || !phone || !password}
                className="w-full py-2.5 rounded-xl bg-secondary text-on-secondary font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {loading ? 'Memeriksa…' : 'Masuk'}
              </button>
            </form>
          ) : step === 'PHONE' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  Nomor WhatsApp
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812xxxxxxx"
                  autoFocus
                  className="w-full bg-surface-container border border-outline-variant/30 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-secondary"
                />
                <p className="text-[11px] text-on-surface-variant">
                  OTP dikirim melalui gateway WhatsApp yang sudah terhubung.
                </p>
              </div>

              {error && <p className="text-xs text-error">{error}</p>}

              <button
                type="submit"
                disabled={loading || !phone}
                className="w-full py-2.5 rounded-xl bg-secondary text-on-secondary font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {loading ? 'Mengirim…' : 'Kirim Kode OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <p className="text-xs text-on-surface-variant">{message}</p>

              {devCode && (
                <div className="rounded-xl bg-tertiary-container/40 border border-tertiary-container px-4 py-3 text-xs text-on-surface">
                  <span className="font-semibold">Mode dev:</span> kode OTP ={' '}
                  <span className="font-mono font-bold text-tertiary text-base">{devCode}</span>
                  <br />
                  <span className="text-on-surface-variant">
                    (Di produksi kode ini dikirim via WhatsApp, tidak ditampilkan di layar.)
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  Kode OTP (6 digit)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="______"
                  autoFocus
                  className="w-full bg-surface-container border border-outline-variant/30 rounded-xl px-4 py-2.5 text-center text-lg tracking-[0.5em] font-mono text-on-surface focus:outline-none focus:border-secondary"
                />
              </div>

              {error && <p className="text-xs text-error">{error}</p>}

              <button
                type="submit"
                disabled={loading || code.length < 6}
                className="w-full py-2.5 rounded-xl bg-secondary text-on-secondary font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {loading ? 'Memverifikasi…' : 'Masuk'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('PHONE');
                  setCode('');
                  setError('');
                }}
                className="w-full text-xs text-on-surface-variant hover:text-secondary transition-colors"
              >
                Ganti nomor / kirim ulang
              </button>
            </form>
          )}

          <p className="text-[11px] text-on-surface-variant border-t border-outline-variant/15 pt-4">
            Role: <span className="font-semibold">ADMIN</span> → dashboard admin,
            <span className="font-semibold"> EMPLOYEE</span> → portal karyawan. Akses diatur otomatis
            dari data pengguna.
          </p>
        </div>
      </div>
    </div>
  );
}
