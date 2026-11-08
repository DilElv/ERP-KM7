import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateSlotPresentation } from '../src/modules/calendar/color-logic';

test('tutup penuh sehari selalu hitam', () => {
  assert.equal(calculateSlotPresentation('AVAILABLE', 10, true).colorCode, 'BLACK');
  assert.equal(calculateSlotPresentation('BOOKED', 11, true).colorCode, 'BLACK');
});

test('blokir manual ganjil amber, genap orange', () => {
  assert.equal(calculateSlotPresentation('BLOCKED', 19).colorCode, 'AMBER');
  assert.equal(calculateSlotPresentation('BLOCKED', 20).colorCode, 'ORANGE');
});

test('slot terisi ganjil biru, genap merah', () => {
  assert.equal(calculateSlotPresentation('BOOKED', 7).colorCode, 'BLUE');
  assert.equal(calculateSlotPresentation('BOOKED', 8).colorCode, 'RED');
});

test('slot tersedia putih dan dapat diklik', () => {
  const slot = calculateSlotPresentation('AVAILABLE', 9);
  assert.equal(slot.colorCode, 'WHITE');
  assert.equal(slot.isClickableForBooking, true);
});
