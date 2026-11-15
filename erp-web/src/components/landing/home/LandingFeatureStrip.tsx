'use client';

import { Reveal } from '../Reveal';

export interface FeatureStripItem {
  icon: string;
  value: string;
  text: string;
}

const DEFAULT_FEATURES: FeatureStripItem[] = [
  { icon: 'sports_soccer', value: '2 Lapangan', text: 'Arena minisoccer siap main' },
  { icon: 'checkroom', value: 'Ruang Ganti', text: 'Shower & loker pemain' },
  { icon: 'local_parking', value: 'Parkir Luas', text: 'Akses nyaman untuk tim' },
];

export function LandingFeatureStrip({ items = DEFAULT_FEATURES, title = '', description = '' }: { items?: FeatureStripItem[]; title?: string; description?: string }) {
  const visible = items.filter((item) => item.value || item.text);
  if (!visible.length) return null;

  return (
    <section id="keunggulan" className="relative z-10 mx-auto -mt-8 max-w-[1240px] px-4 sm:-mt-12 lg:px-6">
      <Reveal>
        <div className="overflow-hidden rounded-[26px] bg-white shadow-[0_20px_55px_rgba(5,38,24,0.14)]">
          {(title || description) && <div className="border-b border-[#E9EFEA] px-5 pb-3 pt-5 sm:px-7"><h2 className="text-lg font-extrabold tracking-tight text-[#10231B]">{title}</h2>{description && <p className="mt-1 text-xs text-[#708077]">{description}</p>}</div>}
          <div className={`grid sm:grid-cols-3`}>
            {visible.map((feature, index) => (
              <div key={`${feature.value}-${index}`} className={`flex items-center gap-4 px-5 py-5 sm:px-7 sm:py-7 ${index > 0 ? 'border-t border-[#E9EFEA] sm:border-l sm:border-t-0' : ''}`}>
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E8F7F1] text-[#087A59]">
                  <span className="material-symbols-outlined">{feature.icon}</span>
                </span>
                <div>
                  <p className="text-sm font-extrabold tracking-tight text-[#10231B]">{feature.value}</p>
                  <p className="mt-1 text-xs text-[#708077]">{feature.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
