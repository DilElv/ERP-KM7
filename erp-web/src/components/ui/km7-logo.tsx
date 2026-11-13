'use client';

import { useEffect, useState } from 'react';

interface Km7LogoProps {
  className?: string;
  imageClassName?: string;
  fallbackClassName?: string;
}

/** Logo CMS yang dipakai konsisten di ruang kerja internal. */
export function Km7Logo({
  className = '',
  imageClassName = '',
  fallbackClassName = '',
}: Km7LogoProps) {
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/landing')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active && typeof data?.logoUrl === 'string' && data.logoUrl) setLogoUrl(data.logoUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <span className={className} aria-hidden="true">
      {logoUrl ? (
        // Logo berasal dari CMS dan dapat berupa URL eksternal.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className={imageClassName} />
      ) : (
        <span className={`material-symbols-outlined ${fallbackClassName}`}>sports_soccer</span>
      )}
    </span>
  );
}
