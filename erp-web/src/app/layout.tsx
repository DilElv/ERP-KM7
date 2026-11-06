import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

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
    <html lang="id" className={`dark ${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-background text-on-surface antialiased font-sans selection:bg-secondary selection:text-on-secondary">
        {children}
      </body>
    </html>
  );
}
