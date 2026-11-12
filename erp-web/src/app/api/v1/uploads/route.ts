import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  hasValidImageSignature,
  hasValidVideoSignature,
  MAX_UPLOAD_BYTES,
  MAX_VIDEO_BYTES,
  currentStorageProvider,
  storeImage,
  storeVideo,
} from '@/lib/storage';

export const runtime = 'nodejs';

/**
 * POST /api/v1/uploads
 * Unggah gambar (multipart/form-data, field: `file`). Wajib login.
 * Kembalikan `{ success, url, provider }`.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, message: 'Belum login.' }, { status: 401 });
  }

  const role = (session.user as { role?: string }).role;
  if (role !== 'ADMIN' && role !== 'EMPLOYEE') {
    return NextResponse.json(
      { success: false, message: 'Unggahan ini hanya tersedia untuk akun karyawan.' },
      { status: 403 }
    );
  }

  try {
    const form = await req.formData();
    const file = form.get('file');

    if (!file || typeof file === 'string') {
      return NextResponse.json(
        { success: false, message: 'Berkas gambar (field "file") wajib diisi.' },
        { status: 400 }
      );
    }

    const mime = file.type;
    const isVideo = ALLOWED_VIDEO_MIMES.includes(mime);
    if (!isVideo && !ALLOWED_IMAGE_MIMES.includes(mime)) {
      return NextResponse.json(
        { success: false, message: 'Format harus JPG, PNG, WEBP, MP4, atau WEBM.' },
        { status: 400 }
      );
    }

    const requestedFolder = String(form.get('folder') ?? 'selfies');
    const folder = ['expenses', 'payments', 'landing'].includes(requestedFolder) ? requestedFolder : 'selfies';

    if (isVideo) {
      if (role !== 'ADMIN' || folder !== 'landing') {
        return NextResponse.json(
          { success: false, message: 'Video hanya dapat diunggah Admin ke folder landing.' },
          { status: 403 }
        );
      }
      if (file.size > MAX_VIDEO_BYTES) {
        return NextResponse.json(
          { success: false, message: 'Ukuran video maksimal 20 MB.' },
          { status: 400 }
        );
      }
      const data = Buffer.from(await file.arrayBuffer());
      if (!hasValidVideoSignature(data, mime)) {
        return NextResponse.json(
          { success: false, message: 'Isi berkas tidak sesuai dengan format video yang dipilih.' },
          { status: 400 }
        );
      }
      const url = await storeVideo(data, mime, 'landing');
      return NextResponse.json(
        { success: true, url, provider: currentStorageProvider() },
        { status: 201 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, message: 'Ukuran gambar maksimal 5 MB.' },
        { status: 400 }
      );
    }

    const data = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageSignature(data, mime)) {
      return NextResponse.json(
        { success: false, message: 'Isi berkas tidak sesuai dengan format gambar yang dipilih.' },
        { status: 400 }
      );
    }

    // Folder dibatasi agar tidak bisa menulis ke lokasi sembarang.
    if (requestedFolder === 'landing' && role !== 'ADMIN') {
      return NextResponse.json({ success: false, message: 'Aset landing hanya dapat diunggah Admin.' }, { status: 403 });
    }
    const url = await storeImage(data, mime, folder);

    return NextResponse.json(
      { success: true, url, provider: currentStorageProvider() },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: `Gagal mengunggah: ${err.message}` },
      { status: 500 }
    );
  }
}
