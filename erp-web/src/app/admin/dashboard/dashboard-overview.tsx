'use client';

import { KpiCard, Card, SectionHeader, Button, EmptyState, Badge, QuickAction } from '@/components/ui';
import { cn } from '@/lib/cn';
import RevenueTrendChart, { type LedgerTrendPoint } from './revenue-trend-chart';
import { BOOKING_STATUS_LABEL } from './dashboard-labels';

export type DashboardPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface OverviewBooking {
  id: string;
  customerName: string;
  fieldName: string;
  startHour: number;
  endHour: number;
  bookingCode: string;
  status: string;
  totalAmount: number;
}

export interface OverviewLedger {
  net: number;
  income: number;
  expense: number;
}

interface DashboardOverviewProps {
  selectedDate: string;
  summaryPeriod: DashboardPeriod;
  isLoading: boolean;
  onShiftDate: (days: number) => void;
  onToday: () => void;
  onPeriodChange: (period: DashboardPeriod) => void;
  onOpenTab: (tab: 'CALENDAR' | 'FINANCE' | 'HRIS' | 'LANDING_CMS') => void;
  grandTotalRev: number;
  periodLabel: string;
  totalBookingRev: number;
  bookingCount: number;
  lapanganLedger?: OverviewLedger;
  parkirLedger?: OverviewLedger;
  occupancyPct: number;
  bookedA: number;
  bookedB: number;
  totalSlotsA: number;
  totalSlotsB: number;
  occupancyA: number;
  occupancyB: number;
  netBalance: number;
  revenueSegments: Array<{ label: string; value: number; color: string }>;
  revenueChartTotal: number;
  revenueGradient: string;
  bookingStatusCounts: { PAID: number; PENDING: number; CANCELLED: number };
  bookingTotal: number;
  transactionCount: number;
  expenseCount: number;
  todayBookings: OverviewBooking[];
  ledgerTrend: LedgerTrendPoint[];
}

/**
 * Tab ringkasan dashboard yang dipisahkan dari halaman utama.
 *
 * Semua angka tetap dihitung di halaman dari API operasional/finance; komponen
 * ini hanya menampilkan data dan meneruskan aksi navigasi.
 */
export default function DashboardOverview({
  selectedDate,
  summaryPeriod,
  isLoading,
  onShiftDate,
  onToday,
  onPeriodChange,
  onOpenTab,
  grandTotalRev,
  periodLabel,
  totalBookingRev,
  bookingCount,
  lapanganLedger,
  parkirLedger,
  occupancyPct,
  bookedA,
  bookedB,
  totalSlotsA,
  totalSlotsB,
  occupancyA,
  occupancyB,
  netBalance,
  revenueSegments,
  revenueChartTotal,
  revenueGradient,
  bookingStatusCounts,
  bookingTotal,
  transactionCount,
  expenseCount,
  todayBookings,
  ledgerTrend,
}: DashboardOverviewProps) {
  return (
    <div className="space-y-4">
      <div className="km7-premium-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="km7-eyebrow">Pusat kendali hari ini</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em] text-on-surface">
              Ringkasan Operasional
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              {new Date(`${selectedDate}T00:00:00.000Z`).toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-outline-variant p-1">
              <button
                type="button"
                onClick={() => onShiftDate(-1)}
                aria-label="Hari sebelumnya"
                className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_left</span>
              </button>
              <button
                type="button"
                onClick={onToday}
                className="rounded-md px-2.5 py-1.5 text-[11px] font-bold text-on-surface hover:bg-surface-container"
              >
                Hari ini
              </button>
              <button
                type="button"
                onClick={() => onShiftDate(1)}
                aria-label="Hari berikutnya"
                className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_right</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-surface-container p-1">
              {(
                [
                  { key: 'DAILY', label: 'Harian' },
                  { key: 'WEEKLY', label: '7 Hari' },
                  { key: 'MONTHLY', label: 'Bulan Ini' },
                ] as const
              ).map((period) => (
                <button
                  key={period.key}
                  type="button"
                  onClick={() => onPeriodChange(period.key)}
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                    summaryPeriod === period.key
                      ? 'bg-secondary text-on-secondary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {period.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Omzet"
          icon="payments"
          tone="emerald"
          loading={isLoading}
          value={`Rp ${grandTotalRev.toLocaleString('id-ID')}`}
          hint={`${periodLabel} · Booking Rp ${totalBookingRev.toLocaleString('id-ID')} · ${bookingCount} transaksi lunas`}
        />
        <KpiCard
          label="Kas Lapangan"
          icon="stadium"
          tone="forest"
          loading={isLoading}
          value={
            <span className={cn((lapanganLedger?.net ?? 0) < 0 && 'text-error')}>
              Rp {(lapanganLedger?.net ?? 0).toLocaleString('id-ID')}
            </span>
          }
          hint={`Masuk Rp ${(lapanganLedger?.income ?? 0).toLocaleString('id-ID')} · Keluar Rp ${(lapanganLedger?.expense ?? 0).toLocaleString('id-ID')}`}
        />
        <KpiCard
          label="Kas Parkir"
          icon="local_parking"
          tone="amber"
          loading={isLoading}
          value={
            <span className={cn((parkirLedger?.net ?? 0) < 0 && 'text-error')}>
              Rp {(parkirLedger?.net ?? 0).toLocaleString('id-ID')}
            </span>
          }
          hint={`Masuk Rp ${(parkirLedger?.income ?? 0).toLocaleString('id-ID')} · Keluar Rp ${(parkirLedger?.expense ?? 0).toLocaleString('id-ID')}`}
        />
        <KpiCard
          label="Okupansi Lapangan"
          icon="sports_soccer"
          tone="sky"
          loading={isLoading}
          value={`${occupancyPct}% terisi`}
          hint={`Lapangan A ${bookedA} slot · Lapangan B ${bookedB} slot · Saldo bersih Rp ${netBalance.toLocaleString('id-ID')}`}
        />
      </div>

      <RevenueTrendChart points={ledgerTrend} loading={isLoading} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Booking tanggal terpilih" value={bookingTotal} loading={isLoading} hint={selectedDate} icon="calendar_month" />
        <KpiCard label="Booking menunggu" value={bookingStatusCounts.PENDING} loading={isLoading} hint="Periksa detail di Jadwal Lapangan" tone="amber" icon="schedule" />
        <KpiCard label="Pendapatan parkir" value={`Rp ${(parkirLedger?.income ?? 0).toLocaleString('id-ID')}`} loading={isLoading} hint={periodLabel} icon="local_parking" />
        <KpiCard label="Pengeluaran parkir" value={`Rp ${(parkirLedger?.expense ?? 0).toLocaleString('id-ID')}`} loading={isLoading} hint={periodLabel} tone="amber" icon="payments" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="rounded-2xl border border-outline-variant bg-white p-5 xl:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-on-surface">Komposisi Pendapatan</h3>
              <p className="text-[11px] text-on-surface-variant">{periodLabel}</p>
            </div>
            <span className="material-symbols-outlined text-secondary">donut_large</span>
          </div>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
            <div
              className="relative h-44 w-44 shrink-0 rounded-full"
              style={{ background: revenueGradient }}
              role="img"
              aria-label={`Total pendapatan Rp ${revenueChartTotal.toLocaleString('id-ID')}`}
            >
              <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-white text-center">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Total
                </span>
                <span className="text-lg font-extrabold text-on-surface">
                  Rp {revenueChartTotal.toLocaleString('id-ID')}
                </span>
              </div>
            </div>
            <div className="w-full space-y-3">
              {revenueSegments.length === 0 ? (
                <p className="rounded-lg bg-surface-container px-3 py-4 text-center text-xs text-on-surface-variant">
                  Belum ada pendapatan pada periode ini.
                </p>
              ) : (
                revenueSegments.map((segment) => (
                  <div key={segment.label}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="flex items-center gap-2 font-semibold text-on-surface">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: segment.color }}
                        />
                        {segment.label}
                      </span>
                      <span className="font-mono font-bold text-on-surface">
                        Rp {segment.value.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-container">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${revenueChartTotal ? (segment.value / revenueChartTotal) * 100 : 0}%`,
                          backgroundColor: segment.color,
                        }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-outline-variant bg-white p-5">
          <h3 className="text-sm font-extrabold text-on-surface">Status Booking</h3>
          <p className="text-[11px] text-on-surface-variant">Berdasarkan tanggal terpilih</p>
          <div className="mt-4 space-y-3">
            {[
              { key: 'PAID', label: 'Lunas', color: 'bg-secondary', value: bookingStatusCounts.PAID },
              { key: 'PENDING', label: 'Menunggu', color: 'bg-tertiary', value: bookingStatusCounts.PENDING },
              { key: 'CANCELLED', label: 'Dibatalkan', color: 'bg-slate-400', value: bookingStatusCounts.CANCELLED },
            ].map((status) => {
              const total = Math.max(bookingTotal, 1);
              return (
                <div key={status.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-on-surface">{status.label}</span>
                    <span className="font-mono font-bold text-on-surface">{status.value}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-container">
                    <div
                      className={`h-full rounded-full ${status.color}`}
                      style={{ width: `${(status.value / total) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 rounded-xl bg-surface-container p-3 text-[11px] text-on-surface-variant">
            Total booking: <strong className="text-on-surface">{bookingTotal}</strong> · Transaksi:{' '}
            <strong className="text-on-surface">{transactionCount}</strong> · Pengeluaran:{' '}
            <strong className="text-on-surface">{expenseCount}</strong>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {[
          { label: 'Lapangan A', booked: bookedA, total: totalSlotsA, pct: occupancyA, tone: 'bg-secondary' },
          { label: 'Lapangan B', booked: bookedB, total: totalSlotsB, pct: occupancyB, tone: 'bg-primary' },
        ].map((field) => (
          <div key={field.label} className="rounded-2xl border border-outline-variant bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-on-surface">{field.label}</h3>
              <span className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-bold text-on-surface-variant">
                {field.booked} / {field.total} slot
              </span>
            </div>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-container">
              <div className={`h-full rounded-full ${field.tone}`} style={{ width: `${field.pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-on-surface-variant">{field.pct}% terisi pada tanggal terpilih.</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 sm:p-5 xl:col-span-2">
          <SectionHeader
            eyebrow="Jadwal terpilih"
            title="Booking Hari Ini"
            description={`${todayBookings.length} booking pada tanggal operasional aktif.`}
            icon="confirmation_number"
            action={
              <Button variant="secondary" size="sm" onClick={() => onOpenTab('CALENDAR')}>
                <span className="material-symbols-outlined text-[16px]">calendar_month</span>
                Buka jadwal
              </Button>
            }
          />
          <div className="mt-4 space-y-2">
            {todayBookings.length === 0 ? (
              <EmptyState
                icon="event_busy"
                title="Belum ada booking"
                description="Booking yang masuk pada tanggal ini akan muncul di sini."
                className="py-8"
              />
            ) : (
              todayBookings.slice(0, 5).map((booking) => (
                <div
                  key={booking.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-container/40 px-3 py-2.5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-strong shadow-sm">
                    <span className="material-symbols-outlined text-[17px]">sports_soccer</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold text-ink">
                      {booking.customerName} · {booking.fieldName}
                    </p>
                    <p className="text-[11px] text-muted">
                      {String(booking.startHour).padStart(2, '0')}:00–{String(booking.endHour).padStart(2, '0')}:00 · {booking.bookingCode}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={booking.status === 'PAID' ? 'success' : booking.status === 'PENDING' ? 'warning' : 'neutral'}>
                      {BOOKING_STATUS_LABEL[booking.status] ?? booking.status}
                    </Badge>
                    <span className="text-xs font-extrabold text-ink">
                      Rp {booking.totalAmount.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <SectionHeader
            eyebrow="Pintasan"
            title="Aksi Cepat"
            description="Tugas yang paling sering dilakukan admin."
            icon="bolt"
          />
          <div className="mt-4 space-y-2">
            <QuickAction icon="add_circle" title="Tambah Booking" description="Catat booking manual" onClick={() => onOpenTab('CALENDAR')} />
            <QuickAction icon="calendar_month" title="Kelola Jadwal" description="Blokir atau buka slot" onClick={() => onOpenTab('CALENDAR')} tone="forest" />
            <QuickAction icon="payments" title="Input Keuangan" description="Catat pemasukan/pengeluaran" onClick={() => onOpenTab('FINANCE')} tone="amber" />
            <QuickAction icon="badge" title="Kelola Karyawan" description="Shift dan absensi tim" onClick={() => onOpenTab('HRIS')} tone="sky" />
            <QuickAction icon="palette" title="Akses CMS" description="Ubah konten company profile" onClick={() => onOpenTab('LANDING_CMS')} tone="slate" />
          </div>
        </Card>
      </div>
    </div>
  );
}
