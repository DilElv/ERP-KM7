'use client';

import { useState, type ReactNode } from 'react';

/** Keep editors mounted when switching sections so unsaved inputs are retained. */
export function WorkspaceTabs({ items, label }: { label: string; items: Array<{ id: string; title: string; content: ReactNode }> }) {
  const [selected, setSelected] = useState(items[0]?.id);
  return <div className="space-y-5">
    <nav className="erp-tabs" aria-label={label}>{items.map(item => <button key={item.id} type="button" aria-current={selected === item.id ? 'page' : undefined} onClick={() => setSelected(item.id)}>{item.title}</button>)}</nav>
    {items.map(item => <section key={item.id} hidden={selected !== item.id} aria-label={item.title}>{item.content}</section>)}
  </div>;
}
