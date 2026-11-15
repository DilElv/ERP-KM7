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

const SERIES = [
  { key: 'lapanganIncome', label: 'Lapangan masuk', color: '#173B5E' },
  { key: 'parkirIncome', label: 'Parkir masuk', color: '#F5A623' },
  { key: 'lapanganExpense', label: 'Lapangan keluar', color: '#94A3B8' },
  { key: 'parkirExpense', label: 'Parkir keluar', color: '#DC3545' },
] as const;

/**
 * Tren arus kas 7 hari dari endpoint ledger yang sudah ada.
 *
 * Empat seri ditampilkan terpisah agar Kas Parkir dan Kas Lapangan tidak
 * pernah terlihat sebagai satu saldo gabungan, sesuai aturan bisnis.
 */
export default function RevenueTrendChart({ points, loading = false }: RevenueTrendChartProps) {
  const rows = points.map((point) => ({
    date: point.date,
    lapanganIncome: point.KAS_LAPANGAN.income,
    lapanganExpense: point.KAS_LAPANGAN.expense,
    parkirIncome: point.KAS_PARKIR.income,
    parkirExpense: point.KAS_PARKIR.expense,
  }));
  const max = Math.max(1, ...rows.flatMap((row) => SERIES.map((series) => row[series.key])));
  const hasData = rows.some((row) => SERIES.some((series) => row[series.key] > 0));
  const ledgers = [
    {
      label: 'Kas Lapangan',
      tone: 'text-[#173B5E]',
      income: rows.reduce((sum, row) => sum + row.lapanganIncome, 0),
      expense: rows.reduce((sum, row) => sum + row.lapanganExpense, 0),
    },
    {
      label: 'Kas Parkir',
      tone: 'text-[#B7791F]',
      income: rows.reduce((sum, row) => sum + row.parkirIncome, 0),
      expense: rows.reduce((sum, row) => sum + row.parkirExpense, 0),
    },
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-white p-5" aria-labelledby="revenue-trend-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="revenue-trend-title" className="text-sm font-extrabold text-on-surface">
            Tren Arus Kas 7 Hari
          </h3>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">
            Pemasukan dan pengeluaran ditampilkan per buku kas; saldo Lapangan dan Parkir tidak digabung.
          </p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-bold text-on-surface-variant">
          {SERIES.map((series) => (
            <span key={series.key} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: series.color }}
                aria-hidden="true"
              />
              {series.label}
            </span>
          ))}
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
                <div className="flex h-36 w-full items-end justify-center gap-[2px]">
                  {SERIES.map((series) => (
                    <div
                      key={series.key}
                      className="w-1/4 max-w-4 rounded-t-sm transition-all"
                      style={{
                        height: `${Math.max(
                          row[series.key] > 0 ? 4 : 0,
                          (row[series.key] / max) * 100
                        )}%`,
                        backgroundColor: series.color,
                      }}
                      title={`${dayLabel(row.date)} ${series.label} ${money(row[series.key])}`}
                      aria-label={`${dayLabel(row.date)} ${series.label} ${money(row[series.key])}`}
                    />
                  ))}
                </div>
                <span className="w-full truncate text-center text-[10px] font-semibold text-on-surface-variant">
                  {dayLabel(row.date)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-3 border-t border-outline-variant pt-3 text-[11px] sm:grid-cols-2">
            {ledgers.map((ledger) => (
              <div key={ledger.label} className="rounded-xl bg-surface-container/60 p-3">
                <p className={`font-bold ${ledger.tone}`}>{ledger.label}</p>
                <p className="mt-1 text-on-surface-variant">
                  Masuk{' '}
                  <strong className="block font-mono text-xs text-on-surface">
                    {money(ledger.income)}
                  </strong>
                </p>
                <p className="mt-1 text-on-surface-variant">
                  Keluar{' '}
                  <strong className="block font-mono text-xs text-on-surface">
                    {money(ledger.expense)}
                  </strong>
                </p>
                <p className="mt-1 text-on-surface-variant">
                  Selisih{' '}
                  <strong className="block font-mono text-xs text-on-surface">
                    {money(ledger.income - ledger.expense)}
                  </strong>
                </p>
              </div>
            ))}
          </div>

          <table className="sr-only">
            <caption>Tren arus kas tujuh hari terakhir per buku kas</caption>
            <thead>
              <tr>
                <th>Tanggal</th>
                {SERIES.map((series) => (
                  <th key={series.key}>{series.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date}>
                  <td>{row.date}</td>
                  {SERIES.map((series) => (
                    <td key={series.key}>{row[series.key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
