'use client';

import { useEffect, useState } from 'react';
import { CMS_PAGES } from '@/lib/cms/pages';
import { CMS_PAGE_KEYS } from '@/lib/cms/document';

/** Ikuti nama menu yang dipublikasikan bila admin mengganti label navigasi. */
export function useCmsPages() {
  const [pages, setPages] = useState(CMS_PAGES);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/v1/landing', { signal: controller.signal }).then(response => response.json()).then(data => {
      if (!data.success || !Array.isArray(data.navigation)) return;
      const next = { ...CMS_PAGES };
      for (const key of CMS_PAGE_KEYS) {
        const link = data.navigation.find((item: { href: string; label: string }) => item.href === CMS_PAGES[key].path && item.label?.trim());
        if (link) next[key] = { ...next[key], label: link.label.trim() };
      }
      setPages(next);
    }).catch(() => { /* Label bawaan tetap tersedia saat navigasi gagal dimuat. */ });
    return () => controller.abort();
  }, []);
  return pages;
}
