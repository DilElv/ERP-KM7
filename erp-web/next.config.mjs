/** @type {import('next').NextConfig} */
const nextConfig = {
  // Folder build dapat dialihkan sementara saat deploy atomik, sehingga build
  // baru selesai sebelum folder .next yang sedang dipakai ditukar.
  distDir: process.env.NEXT_DIST_DIR || '.next',

  // Library sisi server yang TIDAK boleh di-bundle oleh Next (dibaca langsung
  // dari node_modules saat runtime) — dipakai untuk export Excel & PDF.
  serverExternalPackages: ['pdfkit', 'exceljs'],

  // Jangan ikut menelusuri berkas yang bukan bagian aplikasi Next.
  // (Mempercepat tahap "Collecting build traces".)
  outputFileTracingExcludes: {
    '*': ['./wa-gateway/**/*', './var/**/*', './design/**/*', './docs/**/*'],
  },

  // Header keamanan dasar (PRD v2 §2). CSP penuh belum dipasang karena Next
  // memakai inline script; header berikut aman untuk semua halaman.
  async headers() {
    return [
      {
        // Font ikon dan media public bersifat versioned/UUID; cache panjang
        // mencegah font besar diunduh ulang pada setiap halaman.
        source: '/fonts/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(self)',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
