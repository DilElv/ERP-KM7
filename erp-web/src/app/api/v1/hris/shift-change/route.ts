import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getEmployeeByUserId } from '@/lib/repo/hris.repo';
import {
  createShiftChangeEvidence,
  getShiftForEmployeeDate,
  listShiftChangeEvidence,
} from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import {
  ALLOWED_IMAGE_MIMES,
  MAX_UPLOAD_BYTES,
  buildFileName,
  hasValidImageSignature,
} from '@/lib/storage';
import { saveToLocalDisk } from '@/lib/storage/local';
import { todayISO } from '@/lib/date';
import { buildShiftLabels, evaluateShiftEvidence, shiftCodeFromNotes } from '@/modules/hr/shift-evidence';
import { ocrShiftEvidence } from '@/modules/hr/shift-ocr';
import { requireAdminAccess } from '@/lib/auth';

export const runtime = 'nodejs';

/**
 * POST /api/v1/hris/shift-change
 * Unggah screenshot WhatsApp + alasan. OCR hanya mengekstrak data; jadwal
 * resmi tidak diubah dan bukti selalu berstatus belum diautentikasi.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, message: 'Belum login.' }, { status: 401 });
  }
  const employee = await getEmployeeByUserId(session.user.id);
  if (!employee) {
    return NextResponse.json(
      { success: false, message: 'Akun ini tidak terhubung ke data karyawan.' },
      { status: 404 }
    );
  }

  try {
    const form = await req.formData();
    const file = form.get('file');
    const reason = String(form.get('reason') ?? '').trim();

    if (!file || typeof file === 'string') {
      return NextResponse.json(
        { success: false, message: 'Screenshot WhatsApp wajib diunggah.' },
        { status: 400 }
      );
    }
    if (reason.length < 5) {
      return NextResponse.json(
        { success: false, message: 'Alasan perubahan shift minimal 5 karakter.' },
        { status: 400 }
      );
    }
    if (reason.length > 500) {
      return NextResponse.json(
        { success: false, message: 'Alasan perubahan shift maksimal 500 karakter.' },
        { status: 400 }
      );
    }
    if (!ALLOWED_IMAGE_MIMES.includes(file.type)) {
      return NextResponse.json(
        { success: false, message: 'Format screenshot harus JPG, PNG, atau WEBP.' },
        { status: 400 }
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, message: 'Ukuran screenshot maksimal 5 MB.' },
        { status: 400 }
      );
    }

    const data = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageSignature(data, file.type)) {
      return NextResponse.json(
        { success: false, message: 'Isi berkas tidak sesuai dengan format gambar.' },
        { status: 400 }
      );
    }

    const attendanceDate = todayISO();
    const initialShift = await getShiftForEmployeeDate(employee.id, attendanceDate);

    // Bukti privat selalu disimpan di disk server, bukan URL publik Cloudinary.
    const screenshotUrl = await saveToLocalDisk(
      'shift-evidence',
      buildFileName(file.type),
      data
    );

    const ocr = await ocrShiftEvidence(data, file.type);
    const extracted = ocr.status === 'SUCCESS' ? ocr.extracted ?? null : null;
    const evaluation = extracted
      ? evaluateShiftEvidence({
          extracted,
          attendanceDate,
          employeeName: employee.nama,
          employeePosition: employee.posisi,
          initialShift: initialShift ?? null,
        })
      : null;
    const labels = buildShiftLabels({
      initialShift: initialShift ?? null,
      proposedStartTime: extracted?.newStartTime,
      proposedEndTime: extracted?.newEndTime,
      proposedOff: extracted?.isOff,
    });

    const evidence = await createShiftChangeEvidence({
      employeeId: employee.id,
      attendanceDate,
      reason,
      screenshotUrl,
      ocrStatus: ocr.status,
      ocrModel: ocr.model ?? null,
      ocrError: ocr.error ?? null,
      ocrRaw: ocr.raw ? { raw: ocr.raw } : undefined,
      detectedName: extracted?.employeeName ?? null,
      detectedDivision: extracted?.division ?? null,
      detectedDate: extracted?.date ?? null,
      dateText: extracted?.dateText ?? null,
      messageTime: extracted?.messageTime ?? null,
      newStartTime: extracted?.newStartTime ?? null,
      newEndTime: extracted?.newEndTime ?? null,
      existingShiftCode: extracted?.existingShiftCode ?? null,
      isOff: extracted?.isOff ?? false,
      initialStartTime: initialShift?.startTime ?? null,
      initialEndTime: initialShift?.endTime ?? null,
      initialShiftCode: shiftCodeFromNotes(initialShift?.notes),
    });

    await recordAudit({
      action: 'SHIFT_CHANGE_EVIDENCE_UPLOAD',
      entity: 'shift_change_evidence',
      entityId: evidence.id,
      actorId: session.user.id,
      actorName: employee.nama,
      actorRole: 'EMPLOYEE',
      metadata: {
        attendanceDate,
        ocrStatus: ocr.status,
        authenticity: 'UNAUTHENTICATED_SCREENSHOT',
        proposedStartTime: extracted?.newStartTime ?? null,
        proposedEndTime: extracted?.newEndTime ?? null,
        isOff: extracted?.isOff ?? false,
      },
    });

    const warnings = evaluation?.warnings ?? [
      ocr.error || 'OCR tidak dapat membaca screenshot.',
      'Bukti tetap disimpan. Absensi dapat dilanjutkan dengan status bukti belum tervalidasi.',
    ];

    return NextResponse.json(
      {
        success: true,
        evidence,
        ocr: {
          status: ocr.status,
          model: ocr.model ?? null,
          error: ocr.error ?? null,
        },
        evaluation,
        labels,
        warnings,
        message:
          ocr.status === 'SUCCESS'
            ? 'Screenshot tersimpan dan OCR selesai. Bukti belum diautentikasi; lanjutkan absensi.'
            : 'Screenshot tersimpan, tetapi OCR gagal. Anda tetap dapat melanjutkan absensi dengan bukti belum tervalidasi.',
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memproses bukti perubahan shift.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

/** GET /api/v1/hris/shift-change?date=YYYY-MM-DD — audit admin. */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || todayISO();
  try {
    const rows = await listShiftChangeEvidence(date);
    return NextResponse.json({ success: true, date, rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat bukti perubahan shift.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
