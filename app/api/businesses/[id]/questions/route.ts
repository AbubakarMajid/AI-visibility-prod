import { z } from "zod";
import { after } from "next/server";
import { apiError, parseBody, routeError } from "@/lib/api";
import { activeEngines } from "@/lib/engines";
import { getAccessPlan } from "@/lib/entitlements";
import { env, isAdmin } from "@/lib/env";
import { createScan, questionsFor, ScanInProgressError } from "@/lib/pipeline/create-scan";
import { CustomQuestions, FULL_QUESTIONS, questionsHash } from "@/lib/pipeline/questions";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { bumpCounter, getCounter, keys, QUESTION_RESCANS_PER_DAY } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

const Body = z.union([z.object({ questions: CustomQuestions }), z.object({ reset: z.literal(true) })]);

/**
 * Save a tracked business's questions (or reset to the suggested set) and
 * re-scan straight away so the report matches. Up to 3 a day per business;
 * weekly scans then keep using the saved list.
 */
export async function PUT(req: Request, ctx: RouteContext<"/api/businesses/[id]/questions">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;

  const db = supabaseAdmin();
  const { data: biz } = await db
    .from("businesses")
    .select("id, owner_id, is_check, tracked, category, city, region, country, services, domain, custom_questions")
    .eq("id", id)
    .maybeSingle();
  if (!biz || biz.owner_id !== user.id) return apiError(404, "not_found", "Business not found");
  if (biz.is_check) return apiError(400, "not_tracked", "Questions can be edited on tracked businesses.");

  const admin = isAdmin(user.email);
  const plan = await getAccessPlan(user);
  if (plan.plan === "free" && !admin) return apiError(403, "plan_required", "Editing questions comes with Pro and Agency.");

  const next = "reset" in body.data ? null : body.data.questions;
  const before = await questionsFor(biz, "full");
  const after_ = next ?? (await questionsFor({ ...biz, custom_questions: null }, "full")).questions;
  if (questionsHash(before.questions) === questionsHash(after_)) return Response.json({ saved: true, scanId: null, unchanged: true });

  const running = await db.from("scans").select("id").eq("business_id", id).eq("kind", "full").in("status", ["queued", "running"]).limit(1);
  if ((running.data ?? []).length) return apiError(409, "scan_running", "A scan is running. Save your questions once it finishes.");
  if (!admin && (await getCounter(keys.questionRescans(id))) >= QUESTION_RESCANS_PER_DAY) {
    return apiError(429, "rescan_limit", `You can change questions and re-scan ${QUESTION_RESCANS_PER_DAY} times a day. Try again tomorrow.`);
  }
  if ((await getCounter(keys.spend())) + FULL_QUESTIONS * activeEngines().length > env("MAX_ENGINE_CALLS_PER_DAY")) {
    return apiError(503, "busy", "We're busy right now. Please try again in an hour.");
  }

  const upd = await db.from("businesses").update({ custom_questions: next }).eq("id", id);
  if (upd.error) return routeError("PUT /api/businesses/[id]/questions", upd.error, "Couldn't save your questions. Please try again.");

  let scanId: string;
  try {
    scanId = await createScan({ ...biz, custom_questions: next }, "full");
  } catch (e) {
    if (e instanceof ScanInProgressError) return apiError(409, "scan_running", "Your questions are saved. A scan is already running, so they'll be used from the next one.");
    return routeError("PUT /api/businesses/[id]/questions", e, "Something went wrong. Please try again.");
  }
  await bumpCounter(keys.questionRescans(id));
  after(() => runPendingAnswers(scanId, 30_000, 55_000).catch((e) => console.error("runPendingAnswers failed", scanId, e)));
  return Response.json({ saved: true, scanId });
}
