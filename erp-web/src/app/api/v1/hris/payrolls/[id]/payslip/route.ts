import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { buildPayslipPdf } from '@/lib/export/payslip';
import { fileResponse, PDF_MIME } from '@/lib/export/response';
import { recordAudit } from '@/lib/repo/audit.repo';
import { getActor, clientIp } from '@/lib/auth';

export const runtime = 'nodejs';

/** GET /api/v1/hris/payrolls/:id/payslip — unduh slip gaji PDF (admin). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { id } = await params;
  try {
    const row = await prisma.payroll.findUnique({
      where: { id },
      include: { employee: { select: { position: true, user: { select: { fullName: true, phone: true } } } } },
    });
    if (!row) {
      return NextResponse.json({ success: false, message: 'Payroll tidak ditemukan.' }, { status: 404 });
    }

    const pdf = await buildPayslipPdf({
      company: 'KM7 Minisoccer Arena',
      period: row.period,
      employeeName: row.employee.user.fullName,
      position: row.employee.position,
      employeePhone: row.employee.user.phone,
      status: row.status,
      paidAt: row.paidAt?.toISOString() ?? null,
      baseSalary: row.baseSalary,
      allowance: row.allowance,
      deduction: row.deduction,
      bpjsKesehatan: row.bpjsKesehatan,
      bpjsKetenagakerjaan: row.bpjsKetenagakerjaan,
      taxPph21: row.taxPph21,
      workDays: row.workDays,
      netAmount: row.netAmount,
      note: row.note,
      ledgerCode: row.ledgerCode,
    });

    const actor = await getActor(req);
    await recordAudit({
      action: 'PAYROLL_PAYSLIP_DOWNLOAD',
      entity: 'payroll',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { employee: row.employee.user.fullName, period: row.period },
    });

    return fileResponse(pdf, PDF_MIME, `slip-gaji-${row.period}-${row.employee.user.fullName.replace(/\s+/g, '-')}.pdf`);
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
