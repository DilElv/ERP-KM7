import {
  BOOKING_STEPS,
  BRAND,
  FAQS,
  FIELD_CARDS,
  GALLERY,
} from '@/lib/landing-data';
import { cmsDocumentSchema, type CmsDocument } from './document';

const id = () => crypto.randomUUID();
const item = () => ({ id: id(), isVisible: true });

const SUPPORT_IMAGES = [
  'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=900&q=80',
];

const mapsSearch = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(BRAND.address)}`;

/**
 * Konten landing default yang mengikuti desain referensi.
 *
 * Dipakai saat halaman `home` belum memiliki section. Setelah CMS diisi,
 * konten published tetap menjadi sumber utama. Semua gambar dan teks dapat
 * diganti dari Visual Content Editor.
 */
export function defaultHomeDocument(): CmsDocument {
  return cmsDocumentSchema.parse({
    version: 1,
    meta: {
      title: 'KM7 Minisoccer — Arena Minisoccer Serpong',
      description:
        'KM7 Minisoccer Arena di Pondok Jagung, Serpong Utara: dua lapangan minisoccer, rumput sintetis, lampu stadion, ruang ganti, musholla, dan parkir luas.',
    },
    sections: [
      {
        id: id(),
        type: 'HERO',
        isVisible: true,
        config: {
          badge: 'KM7 MINISOCCER · SERPONG',
          title: 'More than',
          highlight: 'a game.',
          description:
            'Main lebih nyaman di arena minisoccer KM7. Pilih lapangan, tentukan waktumu, dan booking slot secara langsung.',
          imageUrl: '/background.jpg',
          ctaLabel: 'Booking lapangan',
          ctaHref: '/#cek-jadwal',
        },
      },
      {
        id: id(),
        type: 'FEATURES',
        isVisible: true,
        config: {
          title: '',
          description: '',
          items: [
            { ...item(), icon: 'sports_soccer', value: '2 Lapangan', text: 'Arena minisoccer siap main' },
            { ...item(), icon: 'checkroom', value: 'Ruang Ganti', text: 'Shower & loker pemain' },
            { ...item(), icon: 'local_parking', value: 'Parkir Luas', text: 'Akses nyaman untuk tim' },
          ],
        },
      },
      {
        id: id(),
        type: 'FIELDS',
        isVisible: true,
        config: {
          eyebrow: 'Pilih Lapangan',
          title: 'Sesuaikan arena dengan ritme permainanmu.',
          description:
            'Dua ukuran lapangan untuk format pertandingan yang berbeda. Pilih waktu main, lalu cek slot yang tersedia.',
          items: [
            {
              ...item(),
              label: 'Lapangan A',
              name: 'Lapangan Utama — 25×15m',
              tag: '25×15m · Format 7v7',
              text: FIELD_CARDS[0].text,
              imageUrl: FIELD_CARDS[0].image,
              altText: 'Lapangan A KM7 Minisoccer',
              href: '/jadwal-tarif?field=A#booking-form',
            },
            {
              ...item(),
              label: 'Lapangan B',
              name: 'Lapangan Serbaguna — 20×13m',
              tag: '20×13m · 5v5 / 6v6',
              text: FIELD_CARDS[1].text,
              imageUrl: FIELD_CARDS[1].image,
              altText: 'Lapangan B KM7 Minisoccer',
              href: '/jadwal-tarif?field=B#booking-form',
            },
          ],
        },
      },
      {
        id: id(),
        type: 'STEPS',
        isVisible: true,
        config: {
          eyebrow: 'Booking Flow',
          title: 'Dari pilih waktu sampai lapangan siap dipakai.',
          description:
            'Tentukan detail pertandingan terlebih dahulu. Sistem akan memeriksa slot dan meneruskan proses booking dari data yang dipilih.',
          ctaLabel: 'Mulai Booking',
          ctaHref: '/jadwal-tarif',
          items: BOOKING_STEPS.map((step) => ({ ...item(), title: step.title, text: step.text })),
        },
      },
      {
        id: id(),
        type: 'CARDS',
        isVisible: true,
        config: {
          title: 'Fasilitas lengkap untuk permainan yang lebih nyaman.',
          description:
            'Dua lapangan, ruang ganti, musholla, dan parkir luas untuk tim maupun penonton.',
          cards: [
            {
              ...item(),
              icon: 'sports_soccer',
              title: 'Lapangan A',
              body: 'Arena utama 25×15m',
              href: '/fasilitas',
              imageUrl: '/background.jpg',
              altText: 'Lapangan A · 25×15m',
            },
            {
              ...item(),
              icon: 'stadium',
              title: 'Lapangan B',
              body: 'Arena serbaguna 20×13m',
              href: '/fasilitas',
              imageUrl: FIELD_CARDS[1].image,
              altText: 'Lapangan B · 20×13m',
            },
            {
              ...item(),
              icon: 'checkroom',
              title: 'Ruang Ganti',
              body: 'Shower & loker pemain',
              href: '/fasilitas',
              imageUrl: SUPPORT_IMAGES[0],
              altText: 'Ruang ganti dan shower KM7',
            },
            {
              ...item(),
              icon: 'mosque',
              title: 'Musholla',
              body: 'Bersih & nyaman',
              href: '/fasilitas',
              imageUrl: SUPPORT_IMAGES[1],
              altText: 'Musholla KM7',
            },
          ],
        },
      },
      {
        id: id(),
        type: 'GALLERY',
        isVisible: true,
        config: {
          title: 'Suasana Lapangan KM7',
          description:
            'Lihat detail lapangan dan suasana bermain melalui koleksi foto yang tersedia.',
          items: [
            {
              ...item(),
              imageUrl: '/background.jpg',
              altText: 'Lapangan A KM7 Minisoccer',
              caption: 'Lapangan A · 25×15m',
            },
            {
              ...item(),
              imageUrl: FIELD_CARDS[1].image,
              altText: 'Lapangan B KM7 Minisoccer',
              caption: 'Lapangan B · 20×13m',
            },
            {
              ...item(),
              imageUrl: GALLERY[2].image,
              altText: 'Suasana malam KM7 Minisoccer',
              caption: 'Suasana Malam · Lampu stadion',
            },
          ],
        },
      },
      {
        id: id(),
        type: 'FAQ',
        isVisible: true,
        config: {
          title: 'Pertanyaan yang sering diajukan',
          items: FAQS.map((faq) => ({ ...item(), question: faq.q, answer: faq.a })),
        },
      },
      {
        id: id(),
        type: 'MAP',
        isVisible: true,
        config: {
          title: 'Temukan Kami di Serpong Utara',
          description:
            'Berlokasi strategis di Jl. Raya Serpong, mudah dijangkau dari BSD City, Alam Sutera, Gading Serpong, dan sekitarnya.',
          address: BRAND.address,
          mapsUrl: mapsSearch,
          embedUrl: BRAND.mapsEmbed,
        },
      },
      {
        id: id(),
        type: 'CTA',
        isVisible: true,
        config: {
          title: 'Tentukan waktu mainmu hari ini.',
          body: 'Tentukan lapangan, tanggal, jam, dan durasi permainan untuk melanjutkan ke form booking.',
          buttonLabel: 'Booking Sekarang',
          buttonHref: '/#cek-jadwal',
          imageUrl: '',
          altText: '',
        },
      },
    ],
  });
}
