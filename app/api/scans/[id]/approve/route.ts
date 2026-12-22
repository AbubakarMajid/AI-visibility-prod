import { after } from "next/server";
import { z } from "zod";
import { apiError, checkScanAccess, parseBody, routeError } from "@/lib/api";
import { questionsHash } from "@/lib/pipeline/questions";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

const Body = z.object({
  // Same number of questions as the scan, in order; omitted = keep as written.
  questions: z.array(z.string().trim().min(8).max(200)).min(1).max(10).optional(),
});

/**
 * The user has reviewed (and maybe edited) the questions: save them and start
 * asking. Edits on a tracked business's full scan become its saved questions,
 * so weekly scans ask the same ones.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/scans/[id]/approve">) {
  const { id } = await ctx.params;
  const access = await checkScanAccess(id);
  if (!access) return apiError(404, "not_found", "Scan not found");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;

  const db = supabaseAdmin();
  const scan = await db.from("scans").select("id, kind, approved_at, business_id").eq("id", id).single();
  if (scan.error) return apiError(404, "not_found", "Scan not found");
  if (scan.data.approved_at) return Response.json({ ok: true }); // already started

  const rows = await db.from("answers").select("question_no, question").eq("scan_id", id).order("question_no");
  const current = [...new Map((rows.data ?? []).map((r) => [r.question_no as number, r.question as string])).entries()].sort((a, b) => a[0] - b[0]);

  if (body.data.questions) {
    const next = body.data.questions;
    if (next.length !== current.length) return apiError(400, "bad_input", `Keep ${current.length} questions.`);
    for (let i = 0; i < current.length; i++) {
      const [no, q] = current[i];
      if (next[i] !== q) {
        const upd = await db.from("answers").update({ question: next[i] }).eq("scan_id", id).eq("question_no", no).eq("status", "pending");
        if (upd.error) return routeError("POST /api/scans/[id]/approve", upd.error, "Couldn't save your questions. Please try again.");
      }
    }
    const changed = next.some((q, i) => q !== current[i][1]);
    if (changed) {
      await db.from("scans").update({ questions_hash: questionsHash(next), question_set_id: null }).eq("id", id);
      const biz = await db.from("businesses").select("tracked").eq("id", scan.data.business_id).single();
      if (scan.data.kind === "full" && biz.data?.tracked) {
        await db.from("businesses").update({ custom_questions: next }).eq("id", scan.data.business_id);
      }
    }
  }

  // Only the first approval starts it.
  const ok = await db.from("scans").update({ approved_at: new Date().toISOString() }).eq("id", id).is("approved_at", null).select("id");
  if ((ok.data ?? []).length > 0) after(() => runPendingAnswers(id, 30_000, 55_000).catch((e) => console.error("runPendingAnswers failed", id, e)));
  return Response.json({ ok: true });
}
