'use client';

export interface LedgerTrendPoint {
  date: string;
  KAS_PARKIR: { income: number; expense: number; net: number };
  KAS_LAPANGAN: { income: number; expense: number; net: number };
}

interface RevenueTrendChartProps {
  points: LedgerTrendPoint[];
  loading?: boolean;
}

const money = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00.000Z`).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/**
 * Tren arus kas 7 hari dari endpoint ledger yang sudah ada.
 *
 * Nilai diambil dari dua buku kas terpisah (parkir dan lapangan), lalu
 * dijumlahkan hanya untuk tampilan tren. Buku kas tetap tidak digabung di
 * halaman finance maupun di database.
 */
export default function RevenueTrendChart({ points, loading = false }: RevenueTrendChartProps) {
  const rows = points.map((point) => {
    const income = point.KAS_PARKIR.income + point.KAS_LAPANGAN.income;
    const expense = point.KAS_PARKIR.expense + point.KAS_LAPANGAN.expense;
    return { date: point.date, income, expense, net: income - expense };
  });
  const max = Math.max(1, ...rows.flatMap((row) => [row.income, row.expense]));
  const totalIncome = rows.reduce((sum, row) => sum + row.income, 0);
  const totalExpense = rows.reduce((sum, row) => sum + row.expense, 0);
  const hasData = rows.some((row) => row.income > 0 || row.expense > 0);

  return (
    <section className="rounded-2xl border border-outline-variant bg-white p-5" aria-labelledby="revenue-trend-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="revenue-trend-title" className="text-sm font-extrabold text-on-surface">
            Tren Arus Kas 7 Hari
          </h3>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">
            Pemasukan dan pengeluaran harian dari Kas Lapangan + Kas Parkir, tanpa menggabungkan saldo buku kas.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-bold text-on-surface-variant">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-secondary" aria-hidden="true" />
            Masuk
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-tertiary" aria-hidden="true" />
            Keluar
          </span>
        </div>
      </div>

      {loading ? (
        <div className="mt-5 h-48 animate-pulse rounded-xl bg-surface-container" />
      ) : !hasData ? (
        <p className="mt-5 rounded-xl bg-surface-container px-4 py-8 text-center text-xs text-on-surface-variant">
          Belum ada arus kas pada 7 hari terakhir.
        </p>
      ) : (
        <>
          <div className="mt-5 flex h-48 items-end gap-2 sm:gap-3">
            {rows.map((row) => (
              <div key={row.date} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <div className="flex h-36 w-full items-end justify-center gap-1">
                  <div
                    className="w-1/2 max-w-7 rounded-t-md bg-secondary transition-all"
                    style={{ height: `${Math.max(row.income > 0 ? 4 : 0, (row.income / max) * 100)}%` }}
                    title={`${dayLabel(row.date)} masuk ${money(row.income)}`}
                    aria-label={`${dayLabel(row.date)} masuk ${money(row.income)}`}
                  />
                  <div
                    className="w-1/2 max-w-7 rounded-t-md bg-tertiary transition-all"
                    style={{ height: `${Math.max(row.expense > 0 ? 4 : 0, (row.expense / max) * 100)}%` }}
                    title={`${dayLabel(row.date)} keluar ${money(row.expense)}`}
                    aria-label={`${dayLabel(row.date)} keluar ${money(row.expense)}`}
                  />
                </div>
                <span className="w-full truncate text-center text-[10px] font-semibold text-on-surface-variant">
                  {dayLabel(row.date)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-2 border-t border-outline-variant pt-3 text-[11px] sm:grid-cols-3">
            <p className="text-on-surface-variant">
              Masuk <strong className="block font-mono text-xs text-on-surface">{money(totalIncome)}</strong>
            </p>
            <p className="text-on-surface-variant">
              Keluar <strong className="block font-mono text-xs text-on-surface">{money(totalExpense)}</strong>
            </p>
            <p className="text-on-surface-variant">
              Selisih <strong className="block font-mono text-xs text-on-surface">{money(totalIncome - totalExpense)}</strong>
            </p>
          </div>

          <table className="sr-only">
            <caption>Tren arus kas tujuh hari terakhir</caption>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Masuk</th>
                <th>Keluar</th>
                <th>Selisih</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date}>
                  <td>{row.date}</td>
                  <td>{row.income}</td>
                  <td>{row.expense}</td>
                  <td>{row.net}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
