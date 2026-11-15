import React from 'react';
import { cn } from '@/lib/cn';

/* ------------------------------------------------------------------ */
/* Primitif UI KM7                                                     */
/*                                                                     */
/* Komponen kecil dan tanpa state agar bisa dipakai ulang di dashboard */
/* admin, portal karyawan, dan CMS. Semua memakai token warna KM7      */
/* (brand-forest, brand-emerald, ink, muted, line) yang ditambahkan    */
/* secara additive di tailwind.config.ts.                             */
/* ------------------------------------------------------------------ */

export const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-xl font-bold transition ' +
  'disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none ' +
  'focus-visible:ring-2 focus-visible:ring-brand-emerald/40 focus-visible:ring-offset-2';

const buttonVariants = {
  primary: 'bg-brand-emerald text-white hover:bg-brand-strong shadow-sm',
  secondary: 'border border-line bg-white text-ink hover:border-brand-emerald/50 hover:bg-brand-mint/60',
  ghost: 'text-muted hover:bg-brand-mint/60 hover:text-ink',
  danger: 'border border-error/30 bg-white text-error hover:bg-error-container',
  subtle: 'bg-brand-mint text-brand-strong hover:bg-brand-mint/80',
} as const;

const buttonSizes = {
  sm: 'min-h-9 px-3 text-xs',
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-12 px-5 text-sm',
  icon: 'h-11 w-11',
} as const;

export type ButtonVariant = keyof typeof buttonVariants;
export type ButtonSize = keyof typeof buttonSizes;

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string
): string {
  return cn(buttonBase, buttonVariants[variant], buttonSizes[size], className);
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('km7-ui-card rounded-3xl border border-white/90 bg-white shadow-[0_14px_36px_rgba(15,38,28,0.07)]', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  icon,
  action,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-mint text-brand-strong shadow-[0_8px_20px_rgba(40,104,55,0.12)]">
            <span className="material-symbols-outlined text-[20px]">{icon}</span>
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand-emerald">
              {eyebrow}
            </p>
          )}
          <h2 className="text-lg font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
          {description && (
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">{description}</p>
          )}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

const badgeTones = {
  neutral: 'bg-surface-container text-on-surface-variant',
  success: 'bg-brand-mint text-brand-strong',
  warning: 'bg-amber-50 text-amber-800',
  danger: 'bg-error-container text-on-error-container',
  info: 'bg-sky-50 text-sky-800',
} as const;

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: keyof typeof badgeTones;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold',
        badgeTones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  required,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-xs font-bold text-ink">
        {label}
        {required && <span className="ml-0.5 text-error">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] font-semibold text-error">{error}</p>
      ) : hint ? (
        <p className="text-[11px] leading-relaxed text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputClass =
  'w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition ' +
  'placeholder:text-muted/70 focus:border-brand-emerald focus:ring-2 focus:ring-brand-emerald/15 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-container disabled:text-muted';

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputClass, 'pr-8', className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputClass, 'min-h-24 resize-y', className)} {...props} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn('block animate-pulse rounded-lg bg-surface-container-high', className)} />;
}

const kpiTones = {
  emerald: 'bg-brand-mint text-brand-strong',
  forest: 'bg-brand-forest/10 text-brand-forest',
  amber: 'bg-amber-50 text-amber-800',
  sky: 'bg-sky-50 text-sky-800',
  slate: 'bg-surface-container text-on-surface-variant',
} as const;

export function KpiCard({
  label,
  value,
  hint,
  icon,
  tone = 'emerald',
  loading,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: string;
  tone?: keyof typeof kpiTones;
  loading?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn('km7-kpi p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{label}</p>
        {icon && (
          <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', kpiTones[tone])}>
            <span className="material-symbols-outlined text-[18px]">{icon}</span>
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-32" />
      ) : (
        <p className="mt-2 text-2xl font-extrabold tracking-[-0.02em] text-ink">{value}</p>
      )}
      {hint && <p className="mt-1 text-[11px] leading-relaxed text-muted">{hint}</p>}
    </Card>
  );
}

export function EmptyState({
  icon = 'info',
  title,
  description,
  action,
  className,
}: {
  icon?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface-container/50 px-6 py-10 text-center', className)}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-muted shadow-sm">
        <span className="material-symbols-outlined text-[22px]">{icon}</span>
      </span>
      <p className="mt-3 text-sm font-bold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Kartu aksi cepat dengan ikon, judul, dan keterangan singkat. */
export function QuickAction({
  icon,
  title,
  description,
  onClick,
  tone = 'emerald',
}: {
  icon: string;
  title: string;
  description: string;
  onClick: () => void;
  tone?: keyof typeof kpiTones;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-xl border border-line bg-white p-3 text-left transition hover:border-brand-emerald/40 hover:bg-brand-mint/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-emerald/40"
    >
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', kpiTones[tone])}>
        <span className="material-symbols-outlined text-[19px]">{icon}</span>
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-extrabold text-ink">{title}</span>
        <span className="block truncate text-[11px] text-muted">{description}</span>
      </span>
      <span className="material-symbols-outlined ml-auto text-[16px] text-muted transition group-hover:text-brand-emerald">
        chevron_right
      </span>
    </button>
  );
}
