import { Reveal } from '../Reveal';

const FEATURES = [
  { icon: 'sports_soccer', value: '2 Lapangan', text: 'Arena minisoccer siap main' },
  { icon: 'checkroom', value: 'Ruang Ganti', text: 'Shower & loker pemain' },
  { icon: 'local_parking', value: 'Parkir Luas', text: 'Akses nyaman untuk tim' },
];

export function LandingFeatureStrip() {
  return (
    <section className="relative z-10 mx-auto -mt-8 max-w-[1240px] px-4 sm:-mt-12 lg:px-6">
      <Reveal>
        <div className="grid overflow-hidden rounded-[26px] bg-white shadow-[0_20px_55px_rgba(5,38,24,0.14)] sm:grid-cols-3">
          {FEATURES.map((feature, index) => (
            <div key={feature.value} className={`flex items-center gap-4 px-5 py-5 sm:px-7 sm:py-7 ${index > 0 ? 'border-t border-[#E9EFEA] sm:border-l sm:border-t-0' : ''}`}>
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
      </Reveal>
    </section>
  );
}
