/** @type {import('next').NextConfig} */
const nextConfig = {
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
