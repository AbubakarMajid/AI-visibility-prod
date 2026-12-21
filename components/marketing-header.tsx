import { getUser } from "@/lib/supabase/server";
import { NavLink, SiteHeader } from "./brand";

export async function MarketingHeader({ active }: { active?: "pricing" | "sample" }) {
  const user = await getUser();
  return (
    <SiteHeader>
      <span className="hidden gap-6 sm:flex">
        <NavLink href="/#how">How it works</NavLink>
        <NavLink href="/#faq">FAQ</NavLink>
      </span>
      <NavLink href="/sample" active={active === "sample"}>Sample report</NavLink>
      <NavLink href="/pricing" active={active === "pricing"}>Pricing</NavLink>
      {user ? <NavLink href="/app">My businesses</NavLink> : <NavLink href="/login">Sign in</NavLink>}
    </SiteHeader>
  );
}
