import "server-only";
import * as cheerio from "cheerio";
import { safeFetch } from "@/lib/safe-fetch";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { diffScans, type DiffInput } from "./diff";
import { buildFixPack } from "./fix-pack";
import { linksDomain, mentionsName } from "./match";
import type { BusinessRow } from "./run-answers";
import { computeScore } from "./score";
import { auditSite } from "./site-audit";
import { buildTasks } from "./tasks";

const CUSTOMER_WORD: Record<string, string> = {
  dentist: "patients", orthodontist: "patients", dermatologist: "patients", skin_clinic: "clients", medspa: "clients",
  physiotherapist: "patients", veterinarian: "pet owners", hair_salon: "clients", barber: "clients", nail_salon: "clients",
  spa: "clients", gym: "members", yoga_pilates_studio: "members", law_firm: "clients", real_estate_agent: "clients",
};

/** Full scans only: source checks, website checks, fix pack, tasks and the week-on-week diff. */
export async function buildReport(scanId: string, biz: BusinessRow, done: { text?: string | null }[]) {
  const db = supabaseAdmin();
  const answers = await db.from("answers").select("engine, question, status, mentioned, linked, text").eq("scan_id", scanId);
  const answerTexts = (answers.data ?? []).map((a) => a.text ?? "").filter(Boolean);
  const totalAnswers = done.length;

  const [sourceRows, audit, fixPack] = await Promise.all([
    checkTopSources(scanId, biz),
    biz.website
      ? auditSite({ website: biz.website, city: biz.city, answerTexts, services: biz.services })
      : Promise.resolve({ checks: [], facts: null }),
    buildFixPack(biz),
  ]);

  const tasks = buildTasks({
    sources: sourceRows,
    checks: audit.checks,
    texts: fixPack,
    totalAnswers,
    customerWord: CUSTOMER_WORD[biz.category],
  });

  const changes = await diffWithPrevious(scanId, biz.id, answers.data ?? []);

  await db.from("reports").upsert({ scan_id: scanId, site_checks: audit.checks, fix_pack: fixPack, tasks, changes });
}

/** Fetch the top 5 cited pages and string-match the business to set `lists_you`. */
async function checkTopSources(scanId: string, biz: BusinessRow) {
  const db = supabaseAdmin();
  const { data } = await db.from("scan_sources").select("id, domain, top_url, title, count, kind, lists_you").eq("scan_id", scanId).order("count", { ascending: false });
  const rows = data ?? [];
  await Promise.all(
    rows.slice(0, 5).map(async (r) => {
      if (!r.top_url) return;
      try {
        const page = await safeFetch(r.top_url, 6000); // follows Gemini's redirect links too
        const $ = cheerio.load(page.body);
        $("script, style, noscript").remove();
        const text = $("body").text().replace(/\s+/g, " ");
        r.lists_you = mentionsName(text, biz.name, biz.aliases) || linksDomain(page.body, [], biz.domain);
        const title = $("title").first().text().trim();
        await db.from("scan_sources").update({ lists_you: r.lists_you, top_url: page.url, title: r.title ?? (title || null) }).eq("id", r.id);
      } catch {
        // Blocked or slow page: leave lists_you unknown.
      }
    }),
  );
  return rows;
}

async function diffWithPrevious(scanId: string, businessId: string, currentAnswers: DiffInput["answers"]) {
  const db = supabaseAdmin();
  const prev = await db
    .from("scans")
    .select("id, score, created_at")
    .eq("business_id", businessId)
    .eq("kind", "full")
    .neq("id", scanId)
    .in("status", ["done", "partial"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const curComps = await db.from("scan_competitors").select("name, count").eq("scan_id", scanId);
  const current: DiffInput = { score: computeScore(currentAnswers as never).score, answers: currentAnswers, competitors: curComps.data ?? [] };
  if (!prev.data) return diffScans(current, null);

  const [pa, pc] = await Promise.all([
    db.from("answers").select("engine, question, status, mentioned, linked").eq("scan_id", prev.data.id),
    db.from("scan_competitors").select("name, count").eq("scan_id", prev.data.id),
  ]);
  return diffScans(current, { score: prev.data.score, answers: pa.data ?? [], competitors: pc.data ?? [] });
}
