import { redirect } from "next/navigation";
import { NavLink, PlanBadge, ProfileLink, SiteHeader } from "@/components/brand";
import { accessPlanFor, profileNameFor } from "@/lib/request-cache";
import { getUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const user = await getUser();
  if (!user) redirect("/login?next=/app");
  const [plan, name] = await Promise.all([accessPlanFor(user.id, user.email), profileNameFor(user.id)]);
  return (
    <div className="min-h-dvh bg-page">
      <SiteHeader wide home="/app">
        <NavLink href="/app">My businesses</NavLink>
        <NavLink href="/app/check">Checker</NavLink>
        <PlanBadge plan={plan.admin ? "admin" : plan.plan} />
        <ProfileLink name={name} email={user.email ?? ""} />
      </SiteHeader>
      {children}
    </div>
  );
}
