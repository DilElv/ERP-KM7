import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceMeters } from '../src/lib/geo';
import { base32Decode, base32Encode, currentTotp, verifyTotp } from '../src/lib/totp';
import { csvToObjects, parseCsvText } from '../src/lib/csv';

test('haversine menghitung jarak nol dan satu derajat lintang', () => {
  assert.equal(distanceMeters(-6.2, 106.8, -6.2, 106.8), 0);
  const oneDegree = distanceMeters(0, 0, 0, 1);
  assert.ok(oneDegree > 111_000 && oneDegree < 111_300, `jarak ${oneDegree}`);
});

test('base32 roundtrip dan verifikasi TOTP', () => {
  const raw = Buffer.from('KM7-ERP-SECRET');
  assert.deepEqual(base32Decode(base32Encode(raw)), raw);

  const secret = base32Encode(Buffer.from('12345678901234567890'));
  const code = currentTotp(secret);
  assert.equal(code.length, 6);
  assert.equal(verifyTotp(secret, code), true);
  assert.equal(verifyTotp(secret, '000000'), false);
});

test('parser CSV mendukung kutip dan koma di dalam sel', () => {
  const rows = parseCsvText('nama,catatan\n"Budi, S.Pd","baris ""kutip"""\n');
  assert.deepEqual(rows[0], ['nama', 'catatan']);
  assert.deepEqual(rows[1], ['Budi, S.Pd', 'baris "kutip"']);

  const objects = csvToObjects('Tanggal,Nominal\n2026-11-08,150000\n');
  assert.equal(objects[0].tanggal, '2026-11-08');
  assert.equal(objects[0].nominal, '150000');
});
