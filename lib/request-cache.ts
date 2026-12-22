import "server-only";
import { cache } from "react";
import { getAccessPlan } from "@/lib/entitlements";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Per-request memoised reads shared by the app layout and its pages, so the
 * header and the page body don't each make the same database round trip.
 */
export const accessPlanFor = cache((id: string, email: string | null) => getAccessPlan({ id, email }));

export const profileNameFor = cache(async (id: string): Promise<string | null> => {
  const { data } = await supabaseAdmin().from("profiles").select("full_name").eq("id", id).maybeSingle();
  return data?.full_name ?? null;
});
