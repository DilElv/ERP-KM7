'use client';

import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { cn } from '@/lib/cn';
import { Km7Logo } from '@/components/ui/km7-logo';
import { ADMIN_NAV, ADMIN_NAV_GROUPS, type AdminNavGroup, type AdminTab } from './admin-nav';

interface AdminSidebarProps {
  activeTab: AdminTab;
  onSelect: (tab: AdminTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const GROUP_LABEL: Record<AdminNavGroup, string> = {
  OPERASIONAL: 'Operasional',
  KEUANGAN: 'Keuangan',
  SDM: 'SDM',
  KONTEN: 'Konten',
  SISTEM: 'Sistem',
};

function NavItems({
  activeTab,
  collapsed,
  onSelect,
}: {
  activeTab: AdminTab;
  collapsed: boolean;
  onSelect: (tab: AdminTab) => void;
}) {
  return (
    <>
      {ADMIN_NAV_GROUPS.map((group) => {
        const items = ADMIN_NAV.filter((item) => item.group === group);
        if (!items.length) return null;
        return (
          <div key={group} className={collapsed ? 'mt-3 first:mt-0' : 'mt-5 first:mt-0'}>
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-8 bg-line" />
            ) : (
              <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-muted/80">
                {GROUP_LABEL[group]}
              </p>
            )}
            <nav className={cn('space-y-0.5', collapsed && 'flex flex-col items-center')} aria-label={GROUP_LABEL[group]}>
              {items.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl text-left text-sm font-bold transition',
                      collapsed ? 'h-11 w-11 justify-center' : 'min-h-11 px-3',
                      active
                        ? 'bg-brand-mint text-brand-strong shadow-sm'
                        : 'text-muted hover:bg-brand-mint/50 hover:text-ink'
                    )}
                  >
                    <span className={cn('material-symbols-outlined text-[20px]', active && 'text-brand-emerald')}>
                      {item.icon}
                    </span>
                    {!collapsed && <span className="min-w-0 truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>
        );
      })}
    </>
  );
}

export default function AdminSidebar({
  activeTab,
  onSelect,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const handleSelect = (tab: AdminTab) => {
    onSelect(tab);
    onCloseMobile();
  };

  return (
    <>
      {/* Desktop */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-white transition-[width] duration-200 lg:flex',
          collapsed ? 'w-20 px-2 py-4' : 'w-64 px-3 py-5'
        )}
      >
        <Link
          href="/"
          className={cn(
            'flex items-center gap-3 rounded-2xl bg-brand-deep text-white shadow-[0_10px_24px_rgba(8,42,30,0.18)]',
            collapsed ? 'h-12 w-12 justify-center self-center' : 'px-3 py-3'
          )}
          title="Kembali ke website"
        >
          <Km7Logo
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/10"
            imageClassName="h-full w-full object-contain p-1"
            fallbackClassName="text-[22px] text-brand-lime"
          />
          {!collapsed && (
            <span className="min-w-0">
              <strong className="block text-base leading-tight tracking-tight">KM7</strong>
              <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-white/60">
                Minisoccer ERP
              </span>
            </span>
          )}
        </Link>

        <div className="mt-4 flex-1 overflow-y-auto pb-3">
          <NavItems activeTab={activeTab} collapsed={collapsed} onSelect={onSelect} />
        </div>

        <div className={cn('border-t border-line pt-3', collapsed && 'flex flex-col items-center gap-2')}>
          {!collapsed && (
            <div className="mb-2 flex items-center gap-2 px-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-mint text-brand-strong">
                <span className="material-symbols-outlined text-[17px]">admin_panel_settings</span>
              </span>
              <span className="min-w-0 text-xs">
                <strong className="block truncate text-ink">Administrator</strong>
                <span className="block truncate text-muted">Akun internal KM7</span>
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={cn(
              'flex items-center gap-3 rounded-xl text-xs font-bold text-muted transition hover:bg-brand-mint/60 hover:text-ink',
              collapsed ? 'h-11 w-11 justify-center' : 'min-h-10 w-full px-3'
            )}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            <span className="material-symbols-outlined text-[19px]">
              {collapsed ? 'chevron_right' : 'chevron_left'}
            </span>
            {!collapsed && <span>Ciutkan menu</span>}
          </button>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/login' })}
            className={cn(
              'flex items-center gap-3 rounded-xl text-sm font-semibold text-muted transition hover:bg-error-container hover:text-error',
              collapsed ? 'h-11 w-11 justify-center' : 'min-h-11 w-full px-3'
            )}
            title="Keluar"
          >
            <span className="material-symbols-outlined text-[19px]">logout</span>
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-900/35 lg:hidden"
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-line bg-white px-3 py-5 shadow-xl transition-transform duration-200 lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-hidden={!mobileOpen}
      >
        <div className="flex items-center justify-between px-3">
          <Link href="/" className="flex items-center gap-2 text-ink" onClick={onCloseMobile}>
            <Km7Logo
              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-mint"
              imageClassName="h-full w-full object-contain p-1"
              fallbackClassName="text-[20px] text-brand-strong"
            />
            <span>
              <strong className="block text-base leading-tight tracking-tight">KM7</strong>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Minisoccer ERP
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-2 text-muted hover:bg-surface-container"
            aria-label="Tutup menu"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto pb-3">
          <NavItems activeTab={activeTab} collapsed={false} onSelect={handleSelect} />
        </div>

        <button
          type="button"
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-error-container hover:text-error"
        >
          <span className="material-symbols-outlined text-[19px]">logout</span>
          <span>Keluar</span>
        </button>
      </aside>
    </>
  );
}
