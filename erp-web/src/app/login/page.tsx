'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [needs2fa, setNeeds2fa] = useState(false);
  const [totp, setTotp] = useState('');

  const check2fa = async (identifier: string) => {
    if (!identifier.trim()) return;
    try {
      const res = await fetch('/api/auth/2fa-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      setNeeds2fa(Boolean(data?.enabled));
    } catch {
      setNeeds2fa(false);
    }
  };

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
      const res = await signIn('credentials', { email, password, totp, redirect: false });
      if (res?.error) {
        const enabled = await fetch('/api/auth/2fa-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: email }),
        })
          .then((r) => r.json())
          .then((data) => Boolean(data?.enabled))
          .catch(() => needs2fa);
        setNeeds2fa(enabled);
        setError(
          enabled
            ? 'Email/password atau kode 2FA salah. Masukkan 6 digit dari aplikasi authenticator atau kode cadangan.'
            : 'Email atau password salah.'
        );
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
      // Role Google diverifikasi server terhadap database. Jangan langsung
      // mengirim semua akun ke dashboard admin; post-login memilih portalnya.
      await signIn('google', { callbackUrl: '/post-login' });
    } catch {
      setError('Login Google gagal dimulai. Coba lagi.');
      setLoading(false);
    }
  };

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#08150D] px-4 text-on-surface">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/background.jpg" alt="" aria-hidden="true" className="absolute inset-0 -z-30 h-full w-full object-cover" />
      <div className="absolute inset-0 -z-20 bg-[#08150D]/85" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_80%_20%,rgba(180,232,132,0.16),transparent_28%)]" />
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
                Login dengan email dan password akun
              </p>
            </div>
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

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setNeeds2fa(false);
                }}
                onBlur={(e) => void check2fa(e.target.value)}
                placeholder="nama@email.com"
                autoComplete="username"
                autoFocus
                required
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
                autoComplete="current-password"
                required
                className="w-full bg-surface-container border border-outline-variant/30 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-secondary"
              />
            </div>

            {needs2fa && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  Kode 2FA
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={totp}
                  onChange={(e) => setTotp(e.target.value)}
                  placeholder="6 digit / kode cadangan"
                  required
                  className="w-full bg-surface-container border border-outline-variant/30 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-secondary"
                />
                <p className="text-[11px] text-on-surface-variant">
                  Buka aplikasi authenticator (Google Authenticator/Authy). Kode cadangan juga dapat dipakai sekali.
                </p>
              </div>
            )}

            {error && <p className="text-xs text-error">{error}</p>}

            <button
              type="submit"
              disabled={loading || !email || !password}
              className="w-full py-2.5 rounded-xl bg-secondary text-on-secondary font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? 'Memeriksa…' : 'Masuk'}
            </button>
          </form>

          <p className="text-[11px] leading-relaxed text-on-surface-variant border-t border-outline-variant/15 pt-4">
            Nomor WhatsApp karyawan diatur Admin dari menu <strong>Karyawan &amp; Shift</strong>.
            Nomor tersebut dipakai untuk absensi, bot WhatsApp, dan pencatatan pendapatan parkir —
            bukan untuk login dashboard.
          </p>
        </div>
      </div>
    </div>
  );
}
