import { NextResponse, type NextRequest } from "next/server";
import { ANON_COOKIE } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

function safeNext(n: string | null): string {
  return n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/app";
}

/**
 * Exchange the code for a session, upsert the profile, and claim every
 * anonymous business made from this browser. Then go back to `next`.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  // Stay on the address the person signed in from: the session cookie is set for this host.
  const origin = url.origin;

  // Google sends people back with ?error=… when they cancel or the provider fails.
  if (url.searchParams.get("error")) return NextResponse.redirect(`${origin}/login?error=oauth&next=${encodeURIComponent(next)}`);
  if (!code) return NextResponse.redirect(`${origin}/login?error=missing_code`);
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${origin}/login?error=link_expired&next=${encodeURIComponent(next)}`);

  const user = data.user;
  const db = supabaseAdmin();
  await db.from("profiles").upsert({ id: user.id, email: user.email ?? "" }, { onConflict: "id", ignoreDuplicates: false });

  const anon = req.cookies.get(ANON_COOKIE)?.value;
  if (anon) await db.from("businesses").update({ owner_id: user.id }).eq("anon_token", anon).is("owner_id", null);

  return NextResponse.redirect(`${origin}${next}`);
}
