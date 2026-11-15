/**
 * Logika murni untuk bukti perubahan shift.
 *
 * Modul ini sengaja tidak mengakses database, browser, atau AI provider supaya
 * dapat diuji dan dipakai bersama oleh route OCR, layanan absensi, dan UI.
 *
 * Prinsip penting:
 *  - Screenshot WhatsApp BUKAN bukti kriptografis keaslian instruksi.
 *  - Jam yang terbaca OCR adalah usulan, bukan perubahan resmi jadwal.
 *  - Status keterlambatan tidak boleh difinalkan dari jadwal yang disengketakan.
 */

export type ShiftEvidenceAuthenticity = 'UNAUTHENTICATED_SCREENSHOT';

export interface ShiftOcrExtraction {
  employeeName: string | null;
  division: string | null;
  /** Tanggal yang terlihat pada percakapan, format YYYY-MM-DD. */
  date: string | null;
  /** Teks tanggal asli dari gambar/OCR, untuk audit. */
  dateText: string | null;
  /** Waktu pesan WhatsApp, terpisah dari tanggal dan jam kerja. */
  messageTime: string | null;
  newStartTime: string | null;
  newEndTime: string | null;
  /** Kode shift yang terlihat pada screenshot (mis. P, S, So, M, OFF). */
  existingShiftCode: string | null;
  isOff: boolean;
  confidence: number | null;
  notes: string | null;
}

export interface InitialShift {
  startTime: string;
  endTime: string;
  notes?: string | null;
}

export interface ShiftEvidenceEvaluation {
  nameMatches: boolean | null;
  divisionMatches: boolean | null;
  dateMatches: boolean | null;
  hasProposedSchedule: boolean;
  proposedStartTime: string | null;
  proposedEndTime: string | null;
  proposedOff: boolean;
  warnings: string[];
  authenticity: ShiftEvidenceAuthenticity;
}

const MONTHS: Record<string, string> = {
  januari: '01',
  january: '01',
  februari: '02',
  february: '02',
  maret: '03',
  march: '03',
  april: '04',
  mei: '05',
  may: '05',
  juni: '06',
  june: '06',
  juli: '07',
  july: '07',
  agustus: '08',
  august: '08',
  september: '09',
  oktober: '10',
  october: '10',
  november: '11',
  desember: '12',
  december: '12',
};

const pad = (value: number) => String(value).padStart(2, '0');

function asString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function pick(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
}

/** Ubah berbagai format jam OCR menjadi HH:mm 24 jam. */
export function normalizeTime(value: unknown): string | null {
  const text = asString(value);
  if (!text) return null;
  const cleaned = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  if (/\b(off|libur|tidak masuk)\b/.test(cleaned)) return null;

  const colon = cleaned.match(/(\d{1,2})\s*[:.]\s*(\d{2})/);
  if (colon) {
    const hour = Number(colon[1]);
    const minute = Number(colon[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return `${pad(hour)}:${pad(minute)}`;
    }
    return null;
  }

  const compact = cleaned.match(/\b(\d{3,4})\b/);
  if (compact) {
    const value = compact[1].padStart(4, '0');
    const hour = Number(value.slice(0, 2));
    const minute = Number(value.slice(2));
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return `${pad(hour)}:${pad(minute)}`;
    }
    return null;
  }

  const hourOnly = cleaned.match(/(?:jam|pukul|at)?\s*(\d{1,2})\s*(?:wib|am|pm)?\b/);
  if (hourOnly) {
    let hour = Number(hourOnly[1]);
    if (/\bpm\b/.test(cleaned) && hour >= 1 && hour <= 11) hour += 12;
    if (/\bam\b/.test(cleaned) && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23) return `${pad(hour)}:00`;
  }
  return null;
}

/** Ubah tanggal OCR (ISO, DD/MM/YYYY, atau nama bulan Indonesia) ke ISO. */
export function normalizeDate(value: unknown): string | null {
  const text = asString(value);
  if (!text) return null;
  const cleaned = text.toLowerCase().replace(/\s+/g, ' ').trim();

  const iso = cleaned.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${iso[1]}-${pad(month)}-${pad(day)}`;
    }
  }

  const numeric = cleaned.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${numeric[3]}-${pad(month)}-${pad(day)}`;
    }
  }

  const named = cleaned.match(/\b(\d{1,2})\s+([a-z]+)\s+(20\d{2})\b/);
  if (named) {
    const month = MONTHS[named[2]];
    const day = Number(named[1]);
    if (month && day >= 1 && day <= 31) return `${named[3]}-${month}-${pad(day)}`;
  }

  return null;
}

function normalizeCode(value: unknown): string | null {
  const text = asString(value);
  if (!text) return null;
  const upper = text.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!upper) return null;
  if (['OFF', 'LIBUR', 'L', '0'].includes(upper)) return 'OFF';
  if (upper === 'P' || upper === 'PAGI') return 'P';
  if (upper === 'S' || upper === 'SIANG') return 'S';
  if (upper === 'SO' || upper === 'SORE') return 'So';
  if (upper === 'M' || upper === 'MALAM') return 'M';
  return upper.slice(0, 12);
}

/** Ambil objek JSON pertama dari keluaran model yang mungkin berbalut markdown. */
export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Validasi & normalisasi hasil OCR menjadi bentuk yang stabil. */
export function parseShiftEvidenceOcr(raw: string): ShiftOcrExtraction | null {
  const record = extractJsonObject(raw);
  if (!record) return null;

  const confidenceRaw = Number(pick(record, ['confidence', 'score']));
  const confidence = Number.isFinite(confidenceRaw)
    ? Math.max(0, Math.min(1, confidenceRaw > 1 ? confidenceRaw / 100 : confidenceRaw))
    : null;

  const offRaw = pick(record, ['isOff', 'is_off', 'off']);
  const isOff =
    offRaw === true ||
    (typeof offRaw === 'string' && /\b(off|libur|tidak masuk)\b/i.test(offRaw));

  return {
    employeeName: asString(pick(record, ['employeeName', 'employee_name', 'name', 'nama'])),
    division: asString(pick(record, ['division', 'divisi', 'department', 'position'])),
    date: normalizeDate(pick(record, ['date', 'visibleDate', 'visible_date', 'tanggal'])),
    dateText: asString(pick(record, ['dateText', 'date_text', 'tanggalText', 'date_raw'])),
    messageTime: normalizeTime(
      pick(record, ['messageTime', 'message_time', 'whatsappTime', 'jamPesan'])
    ),
    newStartTime: normalizeTime(
      pick(record, ['newStartTime', 'new_start_time', 'startTime', 'shiftStart', 'jamMasuk'])
    ),
    newEndTime: normalizeTime(
      pick(record, ['newEndTime', 'new_end_time', 'endTime', 'shiftEnd', 'jamPulang'])
    ),
    existingShiftCode: normalizeCode(
      pick(record, ['existingShiftCode', 'existing_shift_code', 'shiftCode', 'kodeShift'])
    ),
    isOff,
    confidence,
    notes: asString(pick(record, ['notes', 'note', 'catatan', 'summary'])),
  };
}

const normalizeWords = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Cocokkan nama meski ada gelar/urutan kata yang berbeda. */
export function namesLikelyMatch(expected: string, detected: string | null): boolean | null {
  if (!detected) return null;
  const expectedTokens = new Set(normalizeWords(expected).split(' ').filter((token) => token.length > 2));
  const detectedTokens = new Set(normalizeWords(detected).split(' ').filter((token) => token.length > 2));
  if (expectedTokens.size === 0 || detectedTokens.size === 0) return null;
  let overlap = 0;
  for (const token of expectedTokens) if (detectedTokens.has(token)) overlap += 1;
  return overlap >= Math.min(2, Math.min(expectedTokens.size, detectedTokens.size));
}

/** Cocokkan divisi/jabatan secara longgar (mis. "Petugas Lapangan" vs "Lapangan"). */
export function divisionsLikelyMatch(expected: string, detected: string | null): boolean | null {
  if (!detected) return null;
  const left = normalizeWords(expected);
  const right = normalizeWords(detected);
  if (!left || !right) return null;
  if (left === right || left.includes(right) || right.includes(left)) return true;
  const leftTokens = new Set(left.split(' ').filter((token) => token.length > 3));
  return right.split(' ').some((token) => token.length > 3 && leftTokens.has(token));
}

export function shiftCodeFromNotes(notes?: string | null): string | null {
  const label = notes?.split('·')[0]?.trim().toLowerCase();
  if (!label) return null;
  if (label.startsWith('pagi')) return 'P';
  if (label.startsWith('siang')) return 'S';
  if (label.startsWith('sore')) return 'So';
  if (label.startsWith('malam')) return 'M';
  if (label.startsWith('libur') || label.startsWith('off')) return 'OFF';
  return null;
}

export function shiftCodeLabel(code: string | null | undefined): string {
  switch (code) {
    case 'P':
      return 'Pagi';
    case 'S':
      return 'Siang';
    case 'So':
      return 'Sore';
    case 'M':
      return 'Malam';
    case 'OFF':
      return 'Libur';
    default:
      return code || '—';
  }
}

export function formatShiftRange(
  startTime?: string | null,
  endTime?: string | null
): string | null {
  if (!startTime && !endTime) return null;
  return `${startTime || '—'}–${endTime || '—'} WIB`;
}

/**
 * Bandingkan hasil OCR dengan data karyawan/jadwal yang tersimpan.
 * Semua ketidaksesuaian menjadi peringatan; tidak ada perubahan jadwal resmi.
 */
export function evaluateShiftEvidence(input: {
  extracted: ShiftOcrExtraction;
  attendanceDate: string;
  employeeName: string;
  employeePosition: string;
  initialShift: InitialShift | null;
}): ShiftEvidenceEvaluation {
  const { extracted, attendanceDate, employeeName, employeePosition, initialShift } = input;
  const warnings: string[] = [];
  const nameMatches = namesLikelyMatch(employeeName, extracted.employeeName);
  const divisionMatches = divisionsLikelyMatch(employeePosition, extracted.division);
  const dateMatches = extracted.date ? extracted.date === attendanceDate : null;

  if (nameMatches === false) {
    warnings.push(
      `Nama pada screenshot (${extracted.employeeName}) tidak cocok dengan akun karyawan (${employeeName}).`
    );
  }
  if (nameMatches === null) warnings.push('Nama karyawan tidak terbaca jelas pada screenshot.');
  if (divisionMatches === false) {
    warnings.push(
      `Divisi pada screenshot (${extracted.division}) tidak cocok dengan jabatan tercatat (${employeePosition}).`
    );
  }
  if (dateMatches === false) {
    warnings.push(
      `Tanggal pada screenshot (${extracted.date}) berbeda dengan tanggal absensi (${attendanceDate}).`
    );
  }
  if (dateMatches === null) warnings.push('Tanggal pada screenshot tidak terbaca jelas.');
  if (!extracted.messageTime) warnings.push('Waktu pesan WhatsApp tidak terbaca terpisah.');

  const validStart = extracted.newStartTime;
  const validEnd = extracted.newEndTime;
  const hasProposedSchedule = Boolean(validStart && validEnd);
  const proposedOff = extracted.isOff;

  if (!hasProposedSchedule && !proposedOff) {
    warnings.push('Jam kerja baru tidak terbaca jelas. Screenshot tetap disimpan sebagai bukti.');
  }
  if (validStart && validEnd && validStart === validEnd) {
    warnings.push('Jam mulai dan jam selesai yang terbaca sama; periksa kembali screenshot.');
  }
  if (initialShift && proposedOff) {
    warnings.push('Screenshot menyebut OFF/libur, tetapi jadwal resmi masih tercatat bekerja.');
  }
  if (extracted.confidence !== null && extracted.confidence < 0.55) {
    warnings.push('Tingkat keyakinan OCR rendah; admin perlu memeriksa screenshot secara manual.');
  }
  if (dateMatches === false || nameMatches === false || divisionMatches === false) {
    warnings.push('Bukti tidak otomatis diterapkan ke jadwal resmi.');
  }

  warnings.push(
    'Screenshot WhatsApp tidak dapat membuktikan keaslian instruksi secara kriptografis; status bukti adalah belum diautentikasi.'
  );

  return {
    nameMatches,
    divisionMatches,
    dateMatches,
    hasProposedSchedule,
    proposedStartTime: hasProposedSchedule ? validStart : null,
    proposedEndTime: hasProposedSchedule ? validEnd : null,
    proposedOff,
    warnings,
    authenticity: 'UNAUTHENTICATED_SCREENSHOT',
  };
}

/** Label shift awal/efektif untuk watermark kamera. */
export function buildShiftLabels(input: {
  initialShift: InitialShift | null;
  proposedStartTime?: string | null;
  proposedEndTime?: string | null;
  proposedOff?: boolean;
}): { initial: string | null; effective: string | null } {
  const initial = input.proposedOff
    ? 'OFF (bukti belum terverifikasi)'
    : formatShiftRange(input.initialShift?.startTime, input.initialShift?.endTime);
  const proposed = formatShiftRange(input.proposedStartTime, input.proposedEndTime);
  return {
    initial,
    effective: proposed ? `${proposed} (usulan, belum terverifikasi)` : null,
  };
}
