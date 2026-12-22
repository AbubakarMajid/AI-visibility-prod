import { redirect } from "next/navigation";
import { NavLink, SiteHeader } from "@/components/brand";
import { SignInForm } from "@/components/sign-in-form";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Sign in · Shortlisted" };

const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : "/app");

export default async function Login({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getUser()) redirect(next);
  return (
    <div className="min-h-dvh bg-page">
      <SiteHeader>
        <NavLink href="/pricing">Pricing</NavLink>
      </SiteHeader>
      <main className="mx-auto max-w-[440px] px-5 pb-20 pt-16">
        <div className="card flex flex-col gap-5 p-6 sm:p-8">
          <div>
            <h1 className="m-0 text-[30px] font-semibold tracking-[-.04em]">Sign in</h1>
            <p className="mt-2 text-[15px] text-muted">We’ll email you a link. No password.</p>
          </div>
          {sp.error && (
            <p role="alert" className="m-0 rounded-xl bg-page px-3 py-2 text-sm">
              {sp.error === "link_expired"
                ? "That link has expired or was already used. Send a new one."
                : sp.error === "oauth"
                  ? "Google sign-in was cancelled or didn't complete. Try again, or use your email."
                  : "Sign-in didn't complete. Try again."}
            </p>
          )}
          <SignInForm next={next} />
        </div>
      </main>
    </div>
  );
}
