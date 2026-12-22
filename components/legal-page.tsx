import type { ReactNode } from "react";
import { Footer } from "@/components/brand";
import { MarketingHeader } from "@/components/marketing-header";
import { LEGAL } from "@/lib/legal";

/** Shared layout for /privacy and /terms: readable column, numbered sections. */
export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-page">
      <MarketingHeader />
      <main className="mx-auto max-w-[760px] px-4 pb-20 pt-12 sm:px-8">
        <p className="eyebrow m-0 text-[11px]">Last updated {LEGAL.updated}</p>
        <h1 className="m-0 mt-2 text-[38px] font-semibold tracking-[-.04em] sm:text-[46px]">{title}</h1>
        <div className="mt-4 text-[16px] leading-relaxed text-[#3A3F4B]">{intro}</div>
        <div className="legal mt-10 flex flex-col gap-9 text-[15px] leading-relaxed text-[#3A3F4B]">{children}</div>
      </main>
      <Footer />
    </div>
  );
}

export function Clause({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section id={`s${n}`} className="flex flex-col gap-3">
      <h2 className="m-0 text-[20px] font-semibold tracking-[-.02em] text-ink">{n}. {title}</h2>
      {children}
    </section>
  );
}
