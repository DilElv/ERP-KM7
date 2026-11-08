import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { getGeofenceSettings, setGeofenceSettings } from '@/lib/geo';
import { recordAudit } from '@/lib/repo/audit.repo';

/** GET /api/v1/hris/geofence — pengaturan lokasi absensi (admin). */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    return NextResponse.json({ success: true, geofence: await getGeofenceSettings() });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** PUT /api/v1/hris/geofence { latitude, longitude, radiusMeters } */
export async function PUT(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const radiusMeters = Number(body?.radiusMeters);
    if (!Number.isFinite(radiusMeters) || radiusMeters < 0 || radiusMeters > 50_000) {
      return NextResponse.json({ success: false, message: 'Radius harus 0–50.000 meter.' }, { status: 400 });
    }
    let latitude: number | null = null;
    let longitude: number | null = null;
    if (body?.latitude !== null && body?.longitude !== null && body?.latitude !== '' && body?.longitude !== '') {
      latitude = Number(body.latitude);
      longitude = Number(body.longitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        return NextResponse.json({ success: false, message: 'Latitude tidak valid.' }, { status: 400 });
      }
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        return NextResponse.json({ success: false, message: 'Longitude tidak valid.' }, { status: 400 });
      }
    }
    const geofence = await setGeofenceSettings({ latitude, longitude, radiusMeters });
    const actor = await getActor(req);
    await recordAudit({
      action: 'ATTENDANCE_GEOFENCE_UPDATE',
      entity: 'system_setting',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: geofence,
    });
    return NextResponse.json({
      success: true,
      geofence,
      message: geofence.enabled
        ? 'Geofence absensi aktif.'
        : 'Geofence dinonaktifkan (koordinat/radius kosong).',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}
