import { Navbar } from '@/components/landing/Navbar';
import { Footer } from '@/components/landing/Footer';

/**
 * Kerangka halaman publik (company profile).
 *
 * Route group `(public)` TIDAK mengubah URL — hanya berbagi Navbar & Footer.
 * Halaman admin/karyawan berada di luar grup ini sehingga tidak terpengaruh.
 *
 * Tema publik: putih dominan (clean), navy hanya untuk teks & footer.
 */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <main className="min-h-screen w-full bg-white text-[#0A1A2F]">{children}</main>
      <Footer />
    </>
  );
}
