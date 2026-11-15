import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedShiftCode, shiftImageModel } from '../src/lib/shift-image';
import type { MonthlyEmployeeSchedule } from '../src/lib/hris-schedule';

const employee = (
  overrides: Partial<MonthlyEmployeeSchedule> & Pick<MonthlyEmployeeSchedule, 'id' | 'nama' | 'label'>
): MonthlyEmployeeSchedule => ({
  posisi: overrides.label,
  phone: '',
  status: 'ACTIVE',
  shifts: [],
  ...overrides,
});

test('export preserves leap month, saved custom times and employee names', () => {
  const input: MonthlyEmployeeSchedule[] = [
    employee({
      id: '1',
      nama: 'Nama panjang karyawan',
      label: 'Security',
      shifts: [
        {
          date: '2028-02-29',
          startTime: '21:30',
          endTime: '05:30',
          notes: 'Manual',
        },
      ],
    }),
  ];
  const original = JSON.stringify(input);
  const model = shiftImageModel('2028-02', input);
  assert.equal(model.dates.length, 29);
  assert.equal(model.days[28].date, '2028-02-29');
  assert.equal(model.groups[0].rows[0].name, input[0].nama);
  assert.equal(model.groups[0].rows[0].cells[28].code, '21:30–05:30');
  assert.equal(model.groups[0].rows[0].cells[0].code, '—');
  assert.equal(JSON.stringify(input), original);
});

test('export groups divisions, shows actual times and rejects invalid months', () => {
  assert.equal(
    savedShiftCode({
      date: '2026-12-01',
      startTime: '14:00',
      endTime: '22:00',
      notes: 'Siang · Security',
    }),
    'S'
  );
  assert.equal(shiftImageModel('2026-12', []).dates.length, 31);
  assert.equal(shiftImageModel('2027-02', []).dates.length, 28);
  assert.throws(() => shiftImageModel('2026-13', []));
});

test('export orders field staff first and marks Sundays plus national holidays', () => {
  const model = shiftImageModel(
    '2026-11',
    [
      employee({ id: 'security', nama: 'Security Satu', label: 'Security' }),
      employee({ id: 'field', nama: 'Lapangan Satu', label: 'Petugas Lapangan' }),
    ],
    ['2026-11-25']
  );
  assert.deepEqual(
    model.groups.map((group) => group.label),
    ['Petugas Lapangan', 'Security']
  );
  assert.equal(model.days[0].weekday, 'Min');
  assert.equal(model.days[0].isSunday, true);
  assert.equal(model.days[24].isHoliday, true);
  assert.equal(model.days[23].isHoliday, false);
});
