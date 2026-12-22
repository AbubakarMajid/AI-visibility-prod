import { NavLink, SiteHeader } from "./brand";
import { AccountNavLink } from "./viewer";

/** Static: the signed-in link is resolved in the browser, so public pages need no server work. */
export function MarketingHeader({ active, transparent = false }: { active?: "pricing" | "sample"; transparent?: boolean }) {
  return (
    <SiteHeader wide={transparent} transparent={transparent}>
      <span className="hidden gap-6 sm:flex">
        <NavLink href="/#how">How it works</NavLink>
        <NavLink href="/#faq">FAQ</NavLink>
      </span>
      <NavLink href="/sample" active={active === "sample"}>Sample report</NavLink>
      <NavLink href="/pricing" active={active === "pricing"}>Pricing</NavLink>
      <AccountNavLink />
    </SiteHeader>
  );
}
