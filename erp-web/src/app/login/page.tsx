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
    <main className="km7-app-shell min-h-screen p-3 text-[#10231B] sm:p-5 lg:p-6">
      <div className="relative mx-auto grid min-h-[calc(100vh-1.5rem)] max-w-[1440px] overflow-hidden rounded-[28px] border border-white bg-white shadow-[0_28px_90px_rgba(11,40,28,0.14)] lg:grid-cols-[1.08fr_0.92fr]">
        <section className="relative hidden overflow-hidden bg-[#07241A] p-10 text-white lg:flex lg:flex-col xl:p-14">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/background.jpg" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-[linear-gradient(145deg,rgba(4,28,19,0.94),rgba(5,49,35,0.76))]" />
          <div className="absolute -right-28 top-16 h-80 w-80 rounded-full border border-emerald-100/20" />
          <div className="absolute -right-8 top-28 h-56 w-56 rounded-full border border-emerald-100/10" />
          <div className="relative z-10 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/12 text-[#8CF1C2] ring-1 ring-white/20"><span className="material-symbols-outlined">sports_soccer</span></span>
            <span><strong className="block text-xl tracking-tight">KM7</strong><span className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-100/70">Minisoccer Arena</span></span>
          </div>
          <div className="relative z-10 my-auto max-w-lg py-16">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#8CF1C2]">Ruang kerja internal</p>
            <h1 className="mt-5 text-5xl font-extrabold leading-[0.98] tracking-[-0.055em] xl:text-6xl">Operasional arena, lebih rapi dan lebih cepat.</h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-white/72">Satu tempat untuk memantau booking, jadwal lapangan, keuangan, dan tim KM7.</p>
            <div className="mt-10 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {[
                ['calendar_month', 'Jadwal', 'Pantau slot lapangan'],
                ['query_stats', 'Keuangan', 'Lihat arus kas'],
                ['badge', 'Tim', 'Kelola shift & absensi'],
              ].map(([icon, title, text]) => <div key={title} className="rounded-2xl border border-white/12 bg-white/[0.08] p-3 backdrop-blur"><span className="material-symbols-outlined text-[19px] text-[#8CF1C2]">{icon}</span><p className="mt-2 text-xs font-extrabold">{title}</p><p className="mt-0.5 text-[10px] leading-relaxed text-white/60">{text}</p></div>)}
            </div>
          </div>
          <p className="relative z-10 text-xs text-white/52">Akses hanya untuk akun terdaftar KM7.</p>
        </section>

        <section className="flex min-h-full items-center justify-center bg-white px-5 py-10 sm:px-10 lg:px-14">
          <div className="w-full max-w-[410px]">
            <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#60736A] transition hover:text-[#0B8A66]"><span className="material-symbols-outlined text-[18px]">arrow_back</span>Kembali ke beranda</Link>
            <div className="mt-10 lg:hidden"><p className="km7-eyebrow">KM7 Minisoccer Arena</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#10231B]">Selamat datang kembali.</h1></div>
            <div className="mt-8"><p className="km7-eyebrow">Akses staf</p><h2 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#10231B]">Masuk ke ruang kerja</h2><p className="mt-2 text-sm leading-relaxed text-[#60736A]">Gunakan email dan password akun Anda. Sistem akan mengarahkan Anda ke portal sesuai peran.</p></div>

            {googleEnabled && <div className="mt-7 space-y-2"><button type="button" onClick={handleGoogleLogin} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D9E4DE] bg-white px-4 py-3 text-sm font-bold text-[#244137] transition hover:border-[#77CDA8] hover:bg-[#F4FCF8] disabled:opacity-50"><span className="material-symbols-outlined text-[18px]">account_circle</span>Masuk dengan Google <span className="font-normal text-[#718278]">(khusus staf)</span></button><p className="text-center text-[11px] text-[#819087]">Hanya email staf yang telah didaftarkan admin.</p></div>}

            <form onSubmit={handlePasswordLogin} className="mt-7 space-y-4">
              <div><label className="mb-2 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#52635A]">Email</label><input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setNeeds2fa(false); }} onBlur={(e) => void check2fa(e.target.value)} placeholder="nama@email.com" autoComplete="username" autoFocus required className="km7-field" /></div>
              <div><label className="mb-2 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#52635A]">Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password akun" autoComplete="current-password" required className="km7-field" /></div>
              {needs2fa && <div className="rounded-2xl border border-[#B7EBD1] bg-[#F2FCF6] p-4"><label className="mb-2 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#287356]">Kode 2FA</label><input type="text" inputMode="numeric" autoComplete="one-time-code" value={totp} onChange={(e) => setTotp(e.target.value)} placeholder="6 digit / kode cadangan" required className="km7-field" /><p className="mt-2 text-[11px] leading-relaxed text-[#4F7463]">Masukkan kode dari aplikasi authenticator atau kode cadangan sekali pakai.</p></div>}
              {error && <p role="alert" className="rounded-xl border border-[#F8C9C5] bg-[#FFF4F3] p-3 text-xs leading-relaxed text-[#B42318]">{error}</p>}
              <button type="submit" disabled={loading || !email || !password} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B8A66] px-4 py-3.5 text-sm font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-[#087354] hover:shadow-[0_12px_24px_rgba(11,138,102,0.22)] disabled:translate-y-0 disabled:opacity-50">{loading ? 'Memeriksa akun…' : <>Masuk ke KM7 <span className="material-symbols-outlined text-[18px]">arrow_forward</span></>}</button>
            </form>
            <p className="mt-7 border-t border-[#E5ECE8] pt-5 text-[11px] leading-relaxed text-[#718278]">Nomor WhatsApp karyawan dikelola admin untuk absensi, bot WhatsApp, dan pendapatan parkir—bukan sebagai identitas login dashboard.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
