import { NextResponse } from 'next/server';
import { bookingService } from '@/modules/booking/booking.service';
import { requireAdminAccess, getActor, clientIp } from '@/lib/auth';
import { validateBookingRequest, type BookingRequestRaw } from '@/lib/validation/booking';
import { recordAudit } from '@/lib/repo/audit.repo';

/**
 * POST /api/v1/bookings/manual
 * Booking manual oleh admin: slot langsung dikunci dan dicatat lunas.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = (await req.json()) as BookingRequestRaw & { note?: unknown };

    const validation = validateBookingRequest(body, { allowPast: true });
    if (!validation.ok) {
      return NextResponse.json({ success: false, message: validation.message }, { status: 400 });
    }

    const actor = await getActor(req);
    const result = await bookingService.createManualBooking({
      ...validation.data,
      bookingSource: 'ADMIN_MANUAL',
    });

    if (!result.success) {
      return NextResponse.json(result, { status: 409 });
    }

    await recordAudit({
      action: 'BOOKING_CREATE_MANUAL',
      entity: 'booking',
      entityId: result.bookingCode ?? null,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: {
        bookingCode: result.bookingCode,
        field: validation.data.fieldName,
        date: validation.data.bookingDate,
        startHour: validation.data.startHour,
        endHour: validation.data.endHour,
        note: body.note ? String(body.note).slice(0, 300) : null,
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Gagal membuat booking manual.' },
      { status: 500 }
    );
  }
}
