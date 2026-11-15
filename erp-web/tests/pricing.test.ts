import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingTotal,
  getDayType,
  hourlyRate,
  ratePer2Hours,
} from '../src/modules/pricing/pricing';
import { RATE_CARD } from '../src/lib/landing-data';

test('rate card per 2 jam Senin–Jumat siang Rp750.000', () => {
  assert.equal(ratePer2Hours('2026-11-09', 10), 750_000); // Senin
  assert.equal(hourlyRate('2026-11-09', 10), 375_000);
});

test('weekday malam memakai tarif Rp1.760.000 per 2 jam', () => {
  assert.equal(ratePer2Hours('2026-11-10', 19), 1_760_000); // Selasa 19:00
  assert.equal(hourlyRate('2026-11-10', 19), 880_000);
});

test('akhir pekan memakai tarif normal seragam', () => {
  assert.equal(ratePer2Hours('2026-11-08', 8), 1_760_000); // Minggu 08:00
  assert.equal(ratePer2Hours('2026-11-08', 17), 1_760_000); // Minggu 17:00
});

test('rate card menampilkan tarif akhir pekan Rp1.760.000 di semua band', () => {
  const weekendRows = RATE_CARD.flatMap((band) =>
    band.rows.filter((row) => row.label === 'Sabtu - Minggu').map((row) => row.price),
  );
  assert.deepEqual(weekendRows, [1_760_000, 1_760_000, 1_760_000]);
});

test('hari libur menimpa tipe hari kerja', () => {
  const holidays = new Set(['2026-11-10']);
  assert.equal(getDayType('2026-11-10', holidays), 'WEEKEND_HOLIDAY');
});

test('total booking dihitung pro-rata per jam', () => {
  // Senin 19:00-21:00 = 2 jam × Rp780.000 = Rp1.560.000
  assert.equal(calculateBookingTotal('2026-11-09', [19, 20]), 1_560_000);
});
