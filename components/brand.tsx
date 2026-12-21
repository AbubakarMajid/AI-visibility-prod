import Link from "next/link";
import type { ReactNode } from "react";
import type { Engine } from "@/lib/engines/types";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 text-ink no-underline hover:text-ink">
      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue text-[15px] font-bold text-white">A</span>
      <span className="text-[17px] font-semibold">AI Visibility Report</span>
    </Link>
  );
}

export function SiteHeader({ children, wide = false, home = "/", transparent = false }: { children?: ReactNode; wide?: boolean; home?: string; transparent?: boolean }) {
  return (
    <header className={transparent ? "relative" : "border-b border-rule bg-white"}>
      <div className={`mx-auto flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8 ${wide ? "max-w-[1200px]" : "max-w-[1040px]"}`}>
        <BrandMark href={home} />
        <nav className="flex items-center gap-5 text-[15px] sm:gap-6">{children}</nav>
      </div>
    </header>
  );
}

export function NavLink({ href, children, active = false }: { href: string; children: ReactNode; active?: boolean }) {
  return (
    <Link href={href} className={`no-underline ${active ? "font-semibold text-ink underline underline-offset-4" : "text-muted hover:text-ink"}`}>
      {children}
    </Link>
  );
}

export function PlanBadge({ plan }: { plan: string }) {
  if (plan === "free") return null;
  return <span className="rounded-md border border-[#B9C2FF] px-2 py-1 font-mono text-[11px] font-medium uppercase tracking-wide text-blue">{plan}</span>;
}

const LOGO: Record<string, { src: string; size: number } | null> = {
  chatgpt: { src: "/logos/chatgpt.svg", size: 14 },
  gemini: { src: "/logos/gemini.svg", size: 14 },
  claude: { src: "/logos/claude.svg", size: 14 },
  perplexity: { src: "/logos/perplexity.svg", size: 14 },
  grok: null,
};

export function EngineLogo({ engine, size = 26, dim = false }: { engine: Engine | "claude" | "perplexity" | "grok"; size?: number; dim?: boolean }) {
  const l = LOGO[engine];
  return (
    <span className="logo" style={{ width: size, height: size, opacity: dim ? 0.5 : 1 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {l ? <img src={l.src} alt="" width={Math.round(size * 0.55)} height={Math.round(size * 0.55)} /> : <span className="text-[8px] font-semibold text-muted">Grok</span>}
    </span>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-rule bg-white">
      <div className="mx-auto flex max-w-[1040px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted sm:px-8">
        <span>AI Visibility Report · scores are estimated from live AI answers</span>
        <span className="flex gap-5">
          <Link href="/pricing" className="text-muted no-underline hover:text-ink">Pricing</Link>
          <Link href="/sample" className="text-muted no-underline hover:text-ink">Sample report</Link>
          <Link href="/login" className="text-muted no-underline hover:text-ink">Sign in</Link>
        </span>
      </div>
    </footer>
  );
}
