/**
 * Watermark absensi yang dibakar ke piksel gambar.
 *
 * Fungsi ini murni canvas (tidak membaca jam perangkat sendiri). Pemanggil
 * wajib memberikan waktu server dan koordinat GPS aktual.
 */

export interface AttendanceWatermarkInput {
  type: 'CHECK-IN' | 'CHECK-OUT';
  employeeName: string;
  employeeId: string;
  /** ISO timestamp dari server, bukan jam perangkat. */
  serverTimestamp: string;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  initialShift?: string | null;
  effectiveShift?: string | null;
}

export function formatWibDate(iso: string): string {
  return new Date(iso).toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatWibTime(iso: string, withSeconds = true): string {
  return new Date(iso).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  });
}

export function formatGps(latitude: number, longitude: number, accuracy?: number | null): string {
  const base = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  return accuracy && Number.isFinite(accuracy) ? `${base} (±${Math.round(accuracy)}m)` : base;
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 4 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1);
  }
  return `${value.trimEnd()}…`;
}

export function drawAttendanceWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: AttendanceWatermarkInput
): void {
  const scale = Math.max(0.7, Math.min(1.45, width / 1100));
  const padding = Math.round(28 * scale);
  const titleSize = Math.round(21 * scale);
  const nameSize = Math.round(29 * scale);
  const detailSize = Math.round(17 * scale);
  const smallSize = Math.round(14 * scale);
  const lineHeight = Math.round(25 * scale);

  const dateLabel = formatWibDate(input.serverTimestamp);
  const timeLabel = formatWibTime(input.serverTimestamp);
  const gpsLabel = formatGps(input.latitude, input.longitude, input.accuracy);
  const lines = [
    `${dateLabel} · ${timeLabel} WIB`,
    `GPS: ${gpsLabel}`,
  ];
  if (input.initialShift) lines.push(`Shift awal: ${input.initialShift}`);
  if (input.effectiveShift) lines.push(`Shift efektif: ${input.effectiveShift}`);

  const barHeight = Math.min(
    Math.round(height * 0.48),
    padding * 2 + titleSize + nameSize + lineHeight * lines.length + smallSize + Math.round(30 * scale)
  );
  const top = height - barHeight;

  const gradient = ctx.createLinearGradient(0, top, 0, height);
  gradient.addColorStop(0, 'rgba(3, 18, 9, 0.02)');
  gradient.addColorStop(0.22, 'rgba(3, 18, 9, 0.84)');
  gradient.addColorStop(1, 'rgba(3, 18, 9, 0.97)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, top, width, barHeight);

  ctx.fillStyle = '#B4E884';
  ctx.fillRect(padding, top + padding, Math.round(70 * scale), Math.round(5 * scale));

  let y = top + padding + Math.round(26 * scale);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${titleSize}px Arial, sans-serif`;
  ctx.fillText(
    fitText(ctx, `KM7 MINISOCCER · ${input.type}`, width - padding * 2),
    padding,
    y
  );

  y += Math.round(12 * scale) + nameSize;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${nameSize}px Arial, sans-serif`;
  ctx.fillText(
    fitText(ctx, `${input.employeeName} · ID ${input.employeeId.slice(0, 8)}`, width - padding * 2),
    padding,
    y
  );

  ctx.font = `600 ${detailSize}px Arial, sans-serif`;
  for (const line of lines) {
    y += lineHeight;
    ctx.fillStyle = line.startsWith('Shift efektif') ? '#B4E884' : 'rgba(255,255,255,0.9)';
    ctx.fillText(fitText(ctx, line, width - padding * 2), padding, y);
  }

  y += Math.round(22 * scale);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `500 ${smallSize}px Arial, sans-serif`;
  ctx.fillText('Waktu server · GPS aktual · watermark permanen', padding, y);
}
