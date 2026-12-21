import { apiError } from "@/lib/api";
import { paddle } from "@/lib/paddle";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

/** Fetch the invoice PDF URL server-side on click, after checking the transaction is the user's. */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const txn = new URL(req.url).searchParams.get("txn") ?? "";
  if (!/^txn_[a-z0-9]+$/i.test(txn)) return apiError(400, "bad_txn", "Bad invoice id");
  const { data: subs } = await supabaseAdmin().from("subscriptions").select("paddle_customer_id").eq("user_id", user.id);
  const customers = new Set((subs ?? []).map((s) => s.paddle_customer_id));
  try {
    const t = await paddle().transactions.get(txn);
    if (!t.customerId || !customers.has(t.customerId)) return apiError(404, "not_found", "Invoice not found");
    const pdf = await paddle().transactions.getInvoicePDF(txn);
    return Response.redirect(pdf.url, 302);
  } catch {
    return apiError(404, "not_found", "Invoice not available yet");
  }
}
