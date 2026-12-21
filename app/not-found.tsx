import Link from "next/link";
import { SiteHeader } from "@/components/brand";

export default function NotFound() {
  return (
    <div className="min-h-dvh bg-page">
      <SiteHeader />
      <main className="mx-auto max-w-[560px] px-5 pb-20 pt-24 text-center">
        <div className="mono text-sm text-muted">404</div>
        <h1 className="mt-3 text-[40px] font-semibold tracking-[-.04em]">This page <span className="accent text-blue">isn’t here.</span></h1>
        <p className="mt-3 text-[16px] text-muted">The link may be old, or the report belongs to a different browser or account.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="btn btn-primary">Run a free check</Link>
          <Link href="/app" className="btn">My businesses</Link>
        </div>
      </main>
    </div>
  );
}
