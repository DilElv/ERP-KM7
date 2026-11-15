import {
  dateInMonth,
  daysInMonth,
  type MonthlyEmployeeSchedule,
  type MonthlyShiftRow,
} from './hris-schedule';

/** Kode ringkas yang berasal dari label shift tersimpan, bukan dari jam. */
export function savedShiftCode(shift?: MonthlyShiftRow): string {
  if (!shift) return '—';
  const label = shift.notes?.split('·')[0]?.trim().toLowerCase();
  return (
    ({ pagi: 'P', siang: 'S', sore: 'So', malam: 'M' } as Record<string, string>)[
      label ?? ''
    ] ?? `${shift.startTime}–${shift.endTime}`
  );
}

const DIVISION_ORDER = ['Petugas Lapangan', 'Security'];

/**
 * Model presentasi murni. Jam kustom tidak pernah ditebak dari pola rotasi;
 * seluruh kode berasal dari baris jadwal yang benar-benar tersimpan.
 */
export function shiftImageModel(
  month: string,
  employees: MonthlyEmployeeSchedule[],
  holidays: readonly string[] = []
) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Bulan tidak valid.');
  const dates = Array.from({ length: daysInMonth(month) }, (_, index) =>
    dateInMonth(month, index + 1)
  );
  const holidaySet = new Set(holidays);
  const days = dates.map((date) => {
    const value = new Date(`${date}T00:00:00Z`);
    return {
      date,
      day: value.getUTCDate(),
      weekday: value.toLocaleDateString('id-ID', {
        weekday: 'short',
        timeZone: 'UTC',
      }),
      isSunday: value.getUTCDay() === 0,
      isHoliday: holidaySet.has(date),
    };
  });

  const labels = [...new Set(employees.map((employee) => employee.label))].sort(
    (a, b) => {
      const left = DIVISION_ORDER.indexOf(a);
      const right = DIVISION_ORDER.indexOf(b);
      if (left === -1 && right === -1) return a.localeCompare(b);
      if (left === -1) return 1;
      if (right === -1) return -1;
      return left - right;
    }
  );

  return {
    month,
    dates,
    days,
    groups: labels.map((label) => {
      const members = employees.filter((employee) => employee.label === label);
      return {
        label,
        rows: members.map((employee) => ({
          name: employee.nama,
          cells: dates.map((date) => {
            const shift = employee.shifts.find((item) => item.date === date);
            return { code: savedShiftCode(shift), shift };
          }),
        })),
        legend: [
          ...new Set(
            members.flatMap((employee) =>
              employee.shifts.map((shift) => {
                const label = shift.notes?.split('·')[0]?.trim();
                const code = savedShiftCode(shift);
                return `${code} = ${label && code.length <= 2 ? `${label} ` : ''}${shift.startTime}–${shift.endTime}`;
              })
            )
          ),
        ],
      };
    }),
  };
}

const COLORS = {
  navy: '#173B5E',
  dark: '#102D49',
  ink: '#172033',
  muted: '#64748B',
  line: '#64748B',
  paper: '#FFFFFF',
  header: '#FFDE69',
  lavender: '#EEE7FA',
  holidayHeader: '#FECACA',
  holidayCell: '#FEE2E2',
  holidayText: '#991B1B',
  emptyCell: '#F8FAFC',
  emptyText: '#94A3B8',
};

const fitText = (
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string => {
  if (context.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && context.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1);
  }
  return `${value}…`;
};

/**
 * Menggambar langsung ke canvas pada resolusi 2x. Tidak mengambil screenshot
 * DOM sehingga hasil tidak bergantung pada viewport, font eksternal, atau CSS.
 */
export async function renderShiftPng(
  month: string,
  employees: MonthlyEmployeeSchedule[],
  holidays: readonly string[] = []
): Promise<Blob> {
  const model = shiftImageModel(month, employees, holidays);
  if (
    !model.groups.some((group) =>
      group.rows.some((row) => row.cells.some((cell) => cell.shift))
    )
  ) {
    throw new Error('Belum ada jadwal tersimpan pada bulan ini.');
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak mendukung ekspor gambar.');

  context.font = 'bold 14px Arial';
  const nameWidth = Math.max(
    180,
    ...employees.map((employee) => context.measureText(employee.nama).width + 32)
  );
  const dateWidth = Math.max(
    ...model.days.map((day) => context.measureText(`${day.day} ${day.weekday}`).width + 10)
  );
  const codeWidth = Math.max(
    ...model.groups.flatMap((group) =>
      group.rows.flatMap((row) =>
        row.cells.map((cell) => context.measureText(cell.code).width + 12)
      )
    )
  );
  const cellWidth = Math.max(42, dateWidth, codeWidth);
  const width = nameWidth + model.dates.length * cellWidth + 48;
  const height =
    112 +
    model.groups.reduce(
      (total, group) =>
        total + 100 + group.rows.length * 32 + group.legend.length * 22,
      0
    ) +
    58;

  // Keep very large schedules below the browser canvas limit while retaining
  // at least 1x pixel density for every cell.
  const scale = Math.max(1, Math.min(2, 16000 / Math.max(width, height)));
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  context.scale(scale, scale);

  context.fillStyle = COLORS.paper;
  context.fillRect(0, 0, width, height);

  const title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  context.fillStyle = COLORS.navy;
  context.font = 'bold 24px Arial';
  context.textAlign = 'center';
  context.fillText(`WORK SCHEDULE ${title.toUpperCase()}`, width / 2, 42);
  context.fillStyle = COLORS.muted;
  context.font = '14px Arial';
  context.fillText('KM7 MINISOCCER · Jadwal tersimpan · WIB', width / 2, 68);

  let y = 90;
  const box = (
    x: number,
    top: number,
    boxWidth: number,
    text: string,
    fill: string,
    color = COLORS.ink
  ) => {
    context.fillStyle = fill;
    context.fillRect(x, top, boxWidth, 32);
    context.strokeStyle = COLORS.line;
    context.lineWidth = 0.5;
    context.strokeRect(x, top, boxWidth, 32);
    context.fillStyle = color;
    context.font = '14px Arial';
    context.textAlign = 'center';
    context.fillText(text, x + boxWidth / 2, top + 21, boxWidth - 4);
  };

  for (const group of model.groups) {
    box(24, y, width - 48, group.label.toUpperCase(), COLORS.header);
    y += 32;

    box(24, y, nameWidth, 'Nama karyawan', COLORS.lavender);
    model.days.forEach((day, index) => {
      box(
        24 + nameWidth + index * cellWidth,
        y,
        cellWidth,
        `${day.day} ${day.weekday}`,
        day.isHoliday || day.isSunday ? COLORS.holidayHeader : COLORS.lavender,
        day.isHoliday || day.isSunday ? COLORS.holidayText : COLORS.ink
      );
    });
    y += 32;

    for (const row of group.rows) {
      context.fillStyle = COLORS.paper;
      context.fillRect(24, y, nameWidth, 32);
      context.strokeStyle = COLORS.line;
      context.lineWidth = 0.5;
      context.strokeRect(24, y, nameWidth, 32);
      context.fillStyle = COLORS.ink;
      context.font = 'bold 14px Arial';
      context.textAlign = 'left';
      context.fillText(
        fitText(context, row.name, nameWidth - 16),
        24 + 8,
        y + 21
      );

      row.cells.forEach((cell, index) => {
        const day = model.days[index];
        box(
          24 + nameWidth + index * cellWidth,
          y,
          cellWidth,
          cell.code,
          day.isHoliday ? COLORS.holidayCell : cell.shift ? COLORS.paper : COLORS.emptyCell,
          cell.shift ? COLORS.ink : COLORS.emptyText
        );
      });
      y += 32;
    }

    context.textAlign = 'left';
    context.fillStyle = COLORS.ink;
    context.font = '14px Arial';
    for (const legend of group.legend) {
      y += 22;
      context.fillText(legend, 24, y);
    }
    y += 38;
  }

  context.textAlign = 'left';
  context.fillStyle = COLORS.muted;
  context.font = '13px Arial';
  context.fillText(
    '— = tidak ada shift tersimpan (libur / belum dijadwalkan). Status sakit atau tidak masuk tidak disimpulkan dari jadwal.',
    24,
    height - 38
  );
  context.fillText(
    'Kepala tanggal merah = Minggu atau hari libur nasional. Jadwal ini dibaca dari data yang sudah tersimpan.',
    24,
    height - 18
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Ekspor PNG gagal.'))),
      'image/png'
    );
  });
}
