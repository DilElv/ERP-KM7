import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paymentMethodLabel, paymentStageLabel, paymentSummary } from '../src/lib/payment-label';

test('label tahap membedakan DP dan pelunasan', () => {
  assert.equal(paymentStageLabel('DP'), 'DP');
  assert.equal(paymentStageLabel('SETTLEMENT'), 'Pelunasan');
  assert.equal(paymentStageLabel('PELUNASAN'), 'Pelunasan');
  assert.equal(paymentStageLabel(null), 'DP');
});

test('label metode pembayaran konsisten untuk tunai dan transfer', () => {
  assert.equal(paymentMethodLabel('TUNAI'), 'Tunai');
  assert.equal(paymentMethodLabel('TRANSFER'), 'Transfer');
  assert.equal(paymentMethodLabel('qris_manual'), 'QRIS manual');
  assert.equal(paymentMethodLabel(undefined), 'Tunai');
});

test('ringkasan pembayaran menyertakan nama tim dan metode', () => {
  assert.equal(paymentSummary('DP', 'TUNAI', 'Garuda'), 'DP · Tim Garuda · Tunai');
  assert.equal(paymentSummary('SETTLEMENT', 'TRANSFER', 'A'), 'Pelunasan · Tim A · Transfer');
});
