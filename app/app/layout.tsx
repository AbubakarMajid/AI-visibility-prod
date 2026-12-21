import { redirect } from "next/navigation";
import { NavLink, PlanBadge, SiteHeader } from "@/components/brand";
import { getAccessPlan } from "@/lib/entitlements";
import { getUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const user = await getUser();
  if (!user) redirect("/login?next=/app");
  const plan = await getAccessPlan(user);
  return (
    <div className="min-h-dvh bg-page">
      <SiteHeader wide home="/app">
        <NavLink href="/app">My businesses</NavLink>
        <NavLink href="/app/check">Checker</NavLink>
        <NavLink href="/app/billing">Billing</NavLink>
        <PlanBadge plan={plan.admin ? "admin" : plan.plan} />
      </SiteHeader>
      {children}
    </div>
  );
}
