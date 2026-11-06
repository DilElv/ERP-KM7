import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { PRICING_RULES, PRICE_UNIT_HOURS } from '@/modules/pricing/pricing';
import { listHolidays } from '@/lib/repo/holiday.repo';

/**
 * GET /api/v1/pricing — Rate Card resmi + hari libur (admin).
 *
 * Rate card adalah kebijakan bisnis (v1.0) dan sengaja hanya bisa dibaca
 * dari sini; perubahan harga harus lewat persetujuan pemilik, bukan UI acak.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const holidays = await listHolidays();
    return NextResponse.json({
      success: true,
      unitHours: PRICE_UNIT_HOURS,
      rules: PRICING_RULES,
      holidays,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
