import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EngineLogo } from "@/components/brand";
import { QuestionsEditor } from "@/components/questions-editor";
import { activeEngines } from "@/lib/engines";
import { ENGINE_LABEL, type Engine } from "@/lib/engines/types";
import { accessPlanFor } from "@/lib/request-cache";
import { isAdmin } from "@/lib/env";
import { categoryLabel } from "@/lib/pipeline/categories";
import { questionsFor } from "@/lib/pipeline/create-scan";
import { CustomQuestions } from "@/lib/pipeline/questions";
import { getCounter, keys, QUESTION_RESCANS_PER_DAY } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";
import { placeOf } from "@/lib/views";

export const metadata = { title: "Questions · Shortlisted" };

type Hit = { engine: Engine; hit: boolean; status: string; rank: number | null };

/** Every question a tracked business is checked on, how it's asked, and the last result. */
export default async function QuestionsPage({ params }: PageProps<"/app/b/[businessId]/questions">) {
  const { businessId } = await params;
  const user = (await getUser())!;
  const db = supabaseAdmin();
  const { data: biz } = await db
    .from("businesses")
    .select("id, owner_id, name, is_check, tracked, category, city, region, country, services, domain, custom_questions")
    .eq("id", businessId)
    .maybeSingle();
  if (!biz || biz.owner_id !== user.id) notFound();
  // Tracked businesses edit their questions in the report's Questions tab; this page stays for one-off checks.
  if (!biz.is_check) redirect(`/app/b/${businessId}?tab=questions`);

  const [plan, current, suggested, last, rescansToday] = await Promise.all([
    accessPlanFor(user.id, user.email),
    questionsFor(biz, "full"),
    questionsFor({ ...biz, custom_questions: null }, "full"),
    db.from("scans").select("id, created_at").eq("business_id", businessId).eq("kind", "full").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    getCounter(keys.questionRescans(businessId)),
  ]);
  const { data: answers } = last.data
    ? await db.from("answers").select("question, engine, status, mentioned, linked, rank").eq("scan_id", last.data.id)
    : { data: [] };
  const resultsFor = (q: string): Hit[] =>
    (answers ?? []).filter((a) => a.question.trim().toLowerCase() === q.trim().toLowerCase()).map((a) => ({ engine: a.engine as Engine, hit: a.status === "done" && !!(a.mentioned || a.linked), status: a.status, rank: a.rank }));

  const isCustom = CustomQuestions.safeParse(biz.custom_questions).success;
  const editable = !biz.is_check && (plan.plan !== "free" || isAdmin(user.email));
  const place = placeOf(biz);
  const engines = activeEngines();

  return (
    <main className="mx-auto flex max-w-[860px] flex-col gap-6 px-4 pb-20 pt-8 sm:px-8">
      <Link href={`/app/b/${businessId}`} className="text-sm text-muted no-underline hover:text-ink">← {biz.name} report</Link>
      <header>
        <div className="eyebrow text-[11px]">{categoryLabel(biz.category)} · {place}{biz.domain && ` · ${biz.domain}`}</div>
        <h1 className="m-0 mt-2 text-[32px] font-semibold tracking-[-.04em] sm:text-[38px]">
          The questions we ask <span className="accent text-blue">about {biz.name}.</span>
        </h1>
        <p className="mt-2 text-[15px] text-muted">
          {current.questions.length} questions, asked to each AI {biz.is_check ? "once for this check" : "every week"}.{" "}
          {isCustom ? "You edited this list." : "Suggested for your business type" + (biz.city ? " and city." : ".")}
          {last.data && <> Results are from the scan on {new Date(last.data.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}.</>}
        </p>
      </header>

      <section className="card p-5 sm:p-6">
        <h2 className="m-0 text-[17px] font-semibold">How each question is asked</h2>
        <p className="mb-0 mt-1 text-sm text-muted">The question is sent exactly as written below. Nothing is added to it, and no business name is suggested.</p>
        <div className="mt-4 flex flex-col">
          {engines.map((e) => (
            <div key={e} className="flex items-start gap-3 border-t border-[#EDEFF3] py-3 text-[14px]">
              <EngineLogo engine={e} />
              <div>
                <strong>{ENGINE_LABEL[e]}</strong>
                <div className="mono mt-0.5 text-[12px] text-muted">
                  {e === "chatgpt"
                    ? `OpenAI Responses API · web search on · ${biz.city ? `approximate location: ${[biz.city, biz.region, biz.country].filter(Boolean).join(", ")}` : "no location"}`
                    : `Gemini API · Google Search grounding on · ${biz.city ? "location only in the question text" : "no location"}`}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <QuestionsEditor
        businessId={businessId}
        editable={editable}
        questions={current.questions.map((q) => ({ q, results: resultsFor(q) }))}
        suggested={suggested.questions}
        isCustom={isCustom}
        rescansLeft={Math.max(0, QUESTION_RESCANS_PER_DAY - rescansToday)}
        engines={engines}
      />
    </main>
  );
}
