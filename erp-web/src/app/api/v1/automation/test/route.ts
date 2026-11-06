import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { n8nAutomationService, type N8nEvent } from '@/modules/automation/n8n.service';

/**
 * POST /api/v1/automation/test
 * Kirim satu event contoh ke webhook n8n untuk menguji koneksi.
 * Body: { event?: 'BOOKING_PAID' | 'EXTERNAL_REVENUE_RECORDED' }
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json().catch(() => ({}));
    const event: N8nEvent =
      body?.event === 'EXTERNAL_REVENUE_RECORDED' ? 'EXTERNAL_REVENUE_RECORDED' : 'BOOKING_PAID';

    const now = new Date().toISOString();

    const result =
      event === 'BOOKING_PAID'
        ? await n8nAutomationService.dispatch(event, {
            bookingCode: `KM7-TEST-${Date.now()}`,
            fieldName: 'Lapangan A',
            bookingDate: now.slice(0, 10),
            startHour: 19,
            endHour: 21,
            customerName: 'Uji Koneksi n8n',
            customerPhone: '6280000000000',
            paymentMethod: 'QRIS (Xendit)',
            totalAmount: 640_000,
            paidAt: now,
          })
        : await n8nAutomationService.dispatch(event, {
            transactionId: `TEST-${Date.now()}`,
            type: 'PARKING',
            amount: 150_000,
            description: 'Uji koneksi webhook parkir',
            reportedByPhone: '6280000000000',
            reportedAt: now,
          });

    return NextResponse.json(
      { success: result.ok, event, result },
      { status: result.ok ? 200 : 502 }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
