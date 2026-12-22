import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

/** Session-aware client for server components and route handlers (RLS applies). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list) store.set(name, value, options);
          } catch {
            // Called from a server component: proxy.ts refreshes the session instead.
          }
        },
      },
    },
  );
}

export type AuthUser = { id: string; email: string | null };

/**
 * The signed-in user, verified from the session's signed JWT (ES256, checked
 * against the project's public keys, which are fetched once and cached), so
 * there is no network round trip per request. Memoised per request with
 * React's cache(): the layout and the page share one check.
 */
export const getUser = cache(async (): Promise<AuthUser | null> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null; // not configured yet (local preview)
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  const email = data.claims.email;
  return { id: sub, email: typeof email === "string" && email ? email : null };
});
