import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KM7 Minisoccer — ERP & Management System',
  description:
    'Sistem Manajemen Minisoccer, Booking Engine, & Mini ERP untuk KM7 Minisoccer Serpong (PT Manasya Anugerah Sejahtera)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="dark">
      <body className="bg-background text-on-surface antialiased font-sans selection:bg-secondary selection:text-on-secondary">
        {children}
      </body>
    </html>
  );
}
