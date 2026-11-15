import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShiftLabels,
  evaluateShiftEvidence,
  normalizeDate,
  normalizeTime,
  parseShiftEvidenceOcr,
  shiftCodeFromNotes,
} from '../src/modules/hr/shift-evidence';

test('OCR jam menerima format titik, titik dua, dan angka rapat', () => {
  assert.equal(normalizeTime('10.00'), '10:00');
  assert.equal(normalizeTime('18:30'), '18:30');
  assert.equal(normalizeTime('2200'), '22:00');
  assert.equal(normalizeTime('jam 9'), '09:00');
  assert.equal(normalizeTime('OFF'), null);
  assert.equal(normalizeTime('25:00'), null);
});

test('OCR tanggal menerima ISO, numerik, dan nama bulan Indonesia', () => {
  assert.equal(normalizeDate('2026-11-15'), '2026-11-15');
  assert.equal(normalizeDate('15/11/2026'), '2026-11-15');
  assert.equal(normalizeDate('15 November 2026'), '2026-11-15');
  assert.equal(normalizeDate('bukan tanggal'), null);
});

test('parse OCR mengambil JSON meski dibungkus markdown', () => {
  const parsed = parseShiftEvidenceOcr(`\`\`\`json
  {
    "employeeName": "Budi Santoso",
    "division": "Petugas Lapangan",
    "date": "15/11/2026",
    "dateText": "15 Nov 2026",
    "messageTime": "09.42",
    "newStartTime": "10.00",
    "newEndTime": "18.00",
    "existingShiftCode": "S",
    "isOff": false,
    "confidence": 92,
    "notes": "Shift digeser"
  }
  \`\`\``);
  assert.ok(parsed);
  assert.equal(parsed?.employeeName, 'Budi Santoso');
  assert.equal(parsed?.date, '2026-11-15');
  assert.equal(parsed?.messageTime, '09:42');
  assert.equal(parsed?.newStartTime, '10:00');
  assert.equal(parsed?.newEndTime, '18:00');
  assert.equal(parsed?.existingShiftCode, 'S');
  assert.equal(parsed?.confidence, 0.92);
});

test('parse OCR menolak keluaran tanpa objek JSON', () => {
  assert.equal(parseShiftEvidenceOcr('Maaf, gambar tidak dapat dibaca.'), null);
  assert.equal(parseShiftEvidenceOcr('{rusak}'), null);
});

test('evaluasi menandai bukti yang cocok sebagai belum diautentikasi', () => {
  const extracted = parseShiftEvidenceOcr(
    JSON.stringify({
      employeeName: 'Budi Santoso',
      division: 'Petugas Lapangan',
      date: '2026-11-15',
      dateText: '15 Nov 2026',
      messageTime: '09:42',
      newStartTime: '10:00',
      newEndTime: '18:00',
      existingShiftCode: 'S',
      isOff: false,
      confidence: 0.9,
    })
  );
  assert.ok(extracted);
  const evaluation = evaluateShiftEvidence({
    extracted: extracted!,
    attendanceDate: '2026-11-15',
    employeeName: 'Budi Santoso',
    employeePosition: 'Petugas Lapangan',
    initialShift: { startTime: '06:00', endTime: '14:00', notes: 'Pagi · Reguler' },
  });
  assert.equal(evaluation.nameMatches, true);
  assert.equal(evaluation.divisionMatches, true);
  assert.equal(evaluation.dateMatches, true);
  assert.equal(evaluation.authenticity, 'UNAUTHENTICATED_SCREENSHOT');
  assert.equal(evaluation.proposedStartTime, '10:00');
  assert.ok(evaluation.warnings.some((warning) => /belum diautentikasi/i.test(warning)));
});

test('evaluasi menandai nama/tanggal tidak cocok dan tidak menerapkan jadwal', () => {
  const extracted = parseShiftEvidenceOcr(
    JSON.stringify({
      employeeName: 'Orang Lain',
      division: 'Security',
      date: '2026-11-14',
      newStartTime: '10:00',
      newEndTime: '18:00',
      confidence: 0.4,
    })
  );
  assert.ok(extracted);
  const evaluation = evaluateShiftEvidence({
    extracted: extracted!,
    attendanceDate: '2026-11-15',
    employeeName: 'Budi Santoso',
    employeePosition: 'Petugas Lapangan',
    initialShift: { startTime: '06:00', endTime: '14:00' },
  });
  assert.equal(evaluation.nameMatches, false);
  assert.equal(evaluation.divisionMatches, false);
  assert.equal(evaluation.dateMatches, false);
  assert.ok(evaluation.warnings.length >= 4);
});

test('kode shift hanya berasal dari label tersimpan', () => {
  assert.equal(shiftCodeFromNotes('Pagi · Reguler'), 'P');
  assert.equal(shiftCodeFromNotes('Malam · Security'), 'M');
  assert.equal(shiftCodeFromNotes('Libur'), 'OFF');
  assert.equal(shiftCodeFromNotes(undefined), null);
});

test('label watermark memisahkan shift awal dan usulan', () => {
  const labels = buildShiftLabels({
    initialShift: { startTime: '06:00', endTime: '14:00' },
    proposedStartTime: '10:00',
    proposedEndTime: '18:00',
  });
  assert.equal(labels.initial, '06:00–14:00 WIB');
  assert.match(labels.effective ?? '', /10:00–18:00 WIB/);
  assert.match(labels.effective ?? '', /belum terverifikasi/);
});
