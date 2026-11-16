import type { CmsPageKey } from './document';

/** Nama halaman dan alamat publik untuk editor dan riwayat. */
export const CMS_PAGES: Record<CmsPageKey, { label: string; path: string }> = {
  home: { label: 'Beranda', path: '/' },
  about: { label: 'Tentang Kami', path: '/tentang' },
  facilities: { label: 'Fasilitas & Lapangan', path: '/fasilitas' },
  location: { label: 'Lokasi & Kontak', path: '/lokasi' },
  reviews: { label: 'Ulasan Komunitas', path: '/ulasan' },
};
