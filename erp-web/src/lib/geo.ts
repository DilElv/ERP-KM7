/**
 * Pengaturan geofence absensi (disimpan di `system_settings`).
 * Koordinat TIDAK di-hardcode; admin mengisi dari dashboard agar valid.
 */

import { prisma } from '@/lib/prisma';
import { setSettingValue } from '@/lib/system-settings';

const KEY_LAT = 'attendance_venue_lat';
const KEY_LNG = 'attendance_venue_lng';
const KEY_RADIUS = 'attendance_radius_m';

export interface GeofenceSettings {
  enabled: boolean;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
}

async function read(key: string): Promise<string | null> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key } });
    return row?.value ?? null;
  } catch {
    return null;
  }
}

export async function getGeofenceSettings(): Promise<GeofenceSettings> {
  const [latRaw, lngRaw, radiusRaw] = await Promise.all([read(KEY_LAT), read(KEY_LNG), read(KEY_RADIUS)]);
  const latitude = latRaw !== null && latRaw.trim() !== '' ? Number(latRaw) : null;
  const longitude = lngRaw !== null && lngRaw.trim() !== '' ? Number(lngRaw) : null;
  const radiusMeters = Math.max(Number(radiusRaw ?? 0) || 0, 0);
  const valid =
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    radiusMeters > 0;
  return {
    enabled: valid,
    latitude: valid ? latitude : null,
    longitude: valid ? longitude : null,
    radiusMeters,
  };
}

export async function setGeofenceSettings(input: {
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
}): Promise<GeofenceSettings> {
  await Promise.all([
    setSettingValue(KEY_LAT, input.latitude === null ? '' : String(input.latitude)),
    setSettingValue(KEY_LNG, input.longitude === null ? '' : String(input.longitude)),
    setSettingValue(KEY_RADIUS, String(Math.max(0, Math.round(input.radiusMeters)))),
  ]);
  return getGeofenceSettings();
}

/** Jarak dua koordinat (meter) memakai formula Haversine. */
export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Validasi posisi karyawan terhadap geofence (bila diaktifkan admin). */
export async function validateAttendanceLocation(
  latitude?: number | null,
  longitude?: number | null
): Promise<{ ok: boolean; message: string }> {
  const fence = await getGeofenceSettings();
  if (!fence.enabled) return { ok: true, message: 'Geofence belum diaktifkan.' };
  if (
    latitude === undefined ||
    latitude === null ||
    longitude === undefined ||
    longitude === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return { ok: false, message: 'Lokasi GPS wajib diaktifkan untuk absensi di area KM7.' };
  }
  const distance = distanceMeters(latitude, longitude, fence.latitude!, fence.longitude!);
  if (distance > fence.radiusMeters) {
    return {
      ok: false,
      message: `Anda berada ${Math.round(distance)} m dari lokasi absensi (maksimal ${fence.radiusMeters} m).`,
    };
  }
  return { ok: true, message: `Lokasi valid (${Math.round(distance)} m dari titik absensi).` };
}
