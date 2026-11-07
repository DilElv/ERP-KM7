import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import {
  ALLOWED_IMAGE_MIMES,
  hasValidImageSignature,
  MAX_UPLOAD_BYTES,
  currentStorageProvider,
  storeImage,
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
    if (!ALLOWED_IMAGE_MIMES.includes(mime)) {
      return NextResponse.json(
        { success: false, message: 'Format harus JPG, PNG, atau WEBP.' },
        { status: 400 }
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
    const requestedFolder = String(form.get('folder') ?? 'selfies');
    if (requestedFolder === 'landing' && role !== 'ADMIN') {
      return NextResponse.json({ success: false, message: 'Aset landing hanya dapat diunggah Admin.' }, { status: 403 });
    }
    const folder = ['expenses', 'payments', 'landing'].includes(requestedFolder) ? requestedFolder : 'selfies';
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
