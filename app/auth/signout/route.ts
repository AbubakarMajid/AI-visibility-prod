import { supabaseServer } from "@/lib/supabase/server";

/** POST only, so a prefetch or a stray link can't sign anyone out. */
export async function POST(req: Request) {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  return Response.redirect(new URL("/", req.url), 303);
}
