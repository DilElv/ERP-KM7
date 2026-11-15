'use client';

export interface FaqItem {
  question: string;
  answer: string;
}

export function FaqSection({ items, title = 'Pertanyaan yang sering diajukan', preview = false }: { items: FaqItem[]; title?: string; preview?: boolean }) {
  const visible = items.filter((item) => item.question || item.answer);
  if (!visible.length) return null;

  return (
    <section id="faq" className="scroll-mt-20 bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-[900px] px-4 lg:px-6">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#087A59]">FAQ</p>
        <h2 className="mt-3 text-[34px] font-extrabold leading-[1] tracking-[-0.05em] text-[#10231B] sm:text-[48px]">{title}</h2>
        <div className="mt-8 space-y-3">
          {visible.map((item, index) => (
            <details key={`${item.question}-${index}`} className="group rounded-2xl border border-[#E1E9E2] bg-[#F8FBF8] p-5 open:border-[#B7D6C3] open:bg-white">
              <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 text-left text-[15px] font-extrabold text-[#10231B]">
                <span>{item.question}</span>
                <span className="material-symbols-outlined shrink-0 text-[#087A59] transition group-open:rotate-45">add</span>
              </summary>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#617269]">{item.answer}</p>
            </details>
          ))}
          {preview && !visible.length && <p className="rounded-2xl border border-dashed border-[#C9D8CC] p-6 text-center text-sm text-[#617269]">Tambahkan minimal satu pertanyaan.</p>}
        </div>
      </div>
    </section>
  );
}
