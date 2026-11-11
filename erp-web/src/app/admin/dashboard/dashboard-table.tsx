'use client';

import React from 'react';
import { cn } from '@/lib/cn';

interface DashboardTableProps {
  children: React.ReactNode;
  /** Lebar minimum agar kolom tetap terbaca di layar sempit. */
  minWidth?: number;
  className?: string;
  containerClassName?: string;
}

/**
 * Pembungkus tabel dashboard yang konsisten.
 *
 * Semua tabel operasional memakai scroll horizontal, ukuran teks, dan
 * pembatas yang sama supaya tampilan tidak berbeda antar tab.
 */
export default function DashboardTable({
  children,
  minWidth,
  className,
  containerClassName,
}: DashboardTableProps) {
  return (
    <div className={cn('overflow-x-auto', containerClassName)}>
      <table
        className={cn('w-full text-left text-xs', className)}
        style={minWidth ? { minWidth: `${minWidth}px` } : undefined}
      >
        {children}
      </table>
    </div>
  );
}
