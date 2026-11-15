'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Native dialog supplies focus trapping, Escape and a top-layer backdrop. */
export function ActionMenu({ children, label }: { children: ReactNode; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ top: 80, right: 16 });
  useEffect(() => {
    const close = () => dialog.current?.close();
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, []);
  return <>
    <button ref={trigger} type="button" className="erp-primary-button" aria-haspopup="dialog" onClick={() => {
      const rect = trigger.current!.getBoundingClientRect();
      setPosition({
        top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 240)),
        right: Math.max(16, window.innerWidth - rect.right),
      });
      if (!dialog.current?.open) dialog.current?.showModal();
    }}>{label} <span aria-hidden="true">⌄</span></button>
    <dialog ref={dialog} aria-label={label} className="erp-action-menu" style={{ '--menu-top': `${position.top}px`, '--menu-right': `${position.right}px` } as React.CSSProperties}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="flex items-center justify-between border-b p-3"><strong>{label}</strong><button type="button" className="h-11 w-11" aria-label="Tutup menu" onClick={() => dialog.current?.close()}>×</button></div>
      <div className="p-3">{children}</div>
    </dialog>
  </>;
}
